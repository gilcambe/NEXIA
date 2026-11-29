import React from 'react';
import DailySpendCard from './DailySpendCard';

const Dashboard = () => {
  return (
    <div className="p-6 space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Card "Gasto de hoje": uma barra por provedor de IA, cor do limite grátis (utilBarColor: amarelo >70%, vermelho >90%). */}
        <DailySpendCard />
      </div>
    </div>
  );
};

export default Dashboard;
