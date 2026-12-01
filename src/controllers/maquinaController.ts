import { Request, Response } from 'express';
import { createD1Driver } from '../../lib/firebase-lite/d1-backend';

const getD1 = () => createD1Driver(process.env.NEXIA_D1_TOKEN!, process.env.NEXIA_D1_ACCOUNT_ID!);

export const maquinaController = {
  async pulso(req: Request, res: Response) {
    const db = getD1();
    const { nome, cpu, ram_total, ram_livre, modelos, ollama_ok } = req.body;
    const visto_em = new Date().toISOString();
    
    await db.prepare('INSERT INTO maquinas (nome, cpu, ram_total, ram_livre, modelos, ollama_ok, visto_em) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(nome) DO UPDATE SET cpu=?, ram_total=?, ram_livre=?, modelos=?, ollama_ok=?, visto_em=?')
      .bind(nome, cpu, ram_total, ram_livre, JSON.stringify(modelos), ollama_ok ? 1 : 0, visto_em,
            cpu, ram_total, ram_livre, JSON.stringify(modelos), ollama_ok ? 1 : 0, visto_em)
      .run();
      
    res.status(200).json({ status: 'ok' });
  },

  async tarefa(req: Request, res: Response) {
    const db = getD1();
    const tarefa = await db.prepare('SELECT * FROM tarefas_locais WHERE status = "pendente" ORDER BY criado_em ASC LIMIT 1').first();
    
    if (!tarefa) {
      return res.status(204).send();
    }
    
    await db.prepare('UPDATE tarefas_locais SET status = "rodando", atualizado_em = ? WHERE id = ?')
      .bind(new Date().toISOString(), tarefa.id)
      .run();
      
    res.json(tarefa);
  },

  async resultado(req: Request, res: Response) {
    const db = getD1();
    const { id, status } = req.body;
    await db.prepare('UPDATE tarefas_locais SET status = ?, atualizado_em = ? WHERE id = ?')
      .bind(status, new Date().toISOString(), id)
      .run();
    res.status(200).json({ status: 'ok' });
  }
};
