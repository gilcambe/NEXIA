import React from 'react';

const VagaRow = ({ vaga, onAcao }) => {
  const toggleStatus = () => {
    onAcao(vaga.pausada ? 'vaga-ligar' : 'vaga-pausar', vaga.vaga);
  };

  return (
    <tr>
      <td className=\"px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900\">#{vaga.vaga}</td>
      <td className=\"px-6 py-4 whitespace-nowrap text-sm text-gray-500\">{vaga.provedor || 'Vaga livre'}</td>
      <td className=\"px-6 py-4 whitespace-nowrap\">
        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${vaga.pausada ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800'}`}>
          {vaga.pausada ? 'Pausada' : 'Ativa'}
        </span>
      </td>
      <td className=\"px-6 py-4 whitespace-nowrap text-right text-sm font-medium\">
        <button onClick={toggleStatus} className=\"text-indigo-600 hover:text-indigo-900 mr-4\">
          {vaga.pausada ? 'Ligar' : 'Pausar'}
        </button>
        <button onClick={() => onAcao('vaga-subir', vaga.vaga)} className=\"text-gray-600 hover:text-gray-900 mr-2\">↑</button>
        <button onClick={() => onAcao('vaga-descer', vaga.vaga)} className=\"text-gray-600 hover:text-gray-900\">↓</button>
      </td>
    </tr>
  );
};

export default VagaRow;
