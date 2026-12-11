---
name: job-agendado
description: quando a tarefa cria ou muda cron, robo, fila ou varredura
---

# SKILL job-agendado

Use esta skill quando a tarefa cria ou muda qualquer processo agendado (cron, robo, fila ou varredura).

Regras de uso:

1. Idempotencia por PR juntado: antes de criar ou mudar, checar se ja existe PR juntado da mesma tarefa ou estado; nunca duplicar processamento.

2. Prazo antes do limite do job: jobs (GitHub Actions, Worker, cron) tem limite de tempo (ex.: 30 min). Pare de pegar itens novos 5 minutos antes do limite. Deixe o restante para a proxima execucao.

3. Log por item feito: cada item processado (ou tentado) deve ser registrado no log com status claro (sucesso/erro/pulado), facilitando auditoria e retomada.
