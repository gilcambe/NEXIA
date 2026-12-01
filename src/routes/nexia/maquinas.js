const maquinaController = require('../controllers/maquinaController');
const { NEXIA_MAQUINA_TOKEN } = process.env;

async function maquinasHandler(event) {
  const auth = event.headers['authorization'];
  if (!auth || auth !== `Bearer ${NEXIA_MAQUINA_TOKEN}`) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Não autorizado' }) };
  }

  const parts = event.path.split('/').filter(Boolean);
  const action = parts[parts.length - 1];
  const body = event.body ? JSON.parse(event.body) : {};

  if (event.httpMethod === 'POST' && action === 'pulso') {
    return { statusCode: 200, body: JSON.stringify(await maquinaController.pulso('nexia', body)) };
  }
  if (event.httpMethod === 'GET' && action === 'tarefa') {
    const tarefa = await maquinaController.getTarefa('nexia');
    return tarefa ? { statusCode: 200, body: JSON.stringify(tarefa) } : { statusCode: 204 };
  }
  if (event.httpMethod === 'POST' && action === 'resultado') {
    return { statusCode: 200, body: JSON.stringify(await maquinaController.resultado('nexia', body)) };
  }

  return { statusCode: 404, body: JSON.stringify({ error: 'Not found' }) };
}

module.exports = { maquinasHandler };
