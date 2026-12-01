import { Router, Request, Response, NextFunction } from 'express';
import { maquinaController } from '../../controllers/maquinaController';

const router = Router();

const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (token !== process.env.NEXIA_MAQUINA_TOKEN) {
    return res.status(401).json({ error: 'Não autorizado' });
  }
  next();
};

router.post('/pulso', authMiddleware, maquinaController.pulso);
router.get('/tarefa', authMiddleware, maquinaController.tarefa);
router.post('/resultado', authMiddleware, maquinaController.resultado);

export default router;
