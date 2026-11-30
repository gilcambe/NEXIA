import React from 'react';
import VagaRow from './VagaRow';

const VagasTable = ({ vagas, onAcao }) => {
  return (
    <div className=\"bg-white shadow rounded-lg overflow-hidden\">
      <table className=\"min-w-full divide-y divide-gray-200\">
        <thead className=\"bg-gray-50\">
          <tr>
            <th className=\"px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider\">Vaga</th>
            <th className=\"px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider\">Provedor</th>
            <th className=\"px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider\">Status</th>
            <th className=\"px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider\">Ações</th>
          </tr>
        </thead>
        <tbody className=\"bg-white divide-y divide-gray-200\">
          {vagas.map((vaga) => (
            <VagaRow key={vaga.vaga} vaga={vaga} onAcao={onAcao} />
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default VagasTable;
