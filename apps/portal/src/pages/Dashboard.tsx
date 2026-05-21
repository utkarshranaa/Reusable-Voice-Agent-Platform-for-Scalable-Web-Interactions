import { useQuery } from '@tanstack/react-query';

interface DashboardStats {
  total_sessions: number;
  active_sessions: number;
  resolved_sessions: number;
  escalated_sessions: number;
  voice_sessions: number;
  text_sessions: number;
  resolution_rate: number;
  escalation_rate: number;
}

export default function Dashboard() {
  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ['analytics', 'summary'],
    queryFn: async () => {
      const response = await fetch('/api/v1/analytics/summary');
      if (!response.ok) throw new Error('Failed to fetch stats');
      return response.json();
    },
  });

  if (isLoading) {
    return <div className="animate-pulse">Loading...</div>;
  }

  const cards = [
    {
      title: 'Total Sessions',
      value: stats?.total_sessions || 0,
      icon: '💬',
      color: 'bg-blue-500',
    },
    {
      title: 'Active Sessions',
      value: stats?.active_sessions || 0,
      icon: '🟢',
      color: 'bg-green-500',
    },
    {
      title: 'Resolution Rate',
      value: `${((stats?.resolution_rate || 0) * 100).toFixed(1)}%`,
      icon: '✅',
      color: 'bg-emerald-500',
    },
    {
      title: 'Escalation Rate',
      value: `${((stats?.escalation_rate || 0) * 100).toFixed(1)}%`,
      icon: '⚠️',
      color: 'bg-amber-500',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Dashboard</h2>
        <p className="text-gray-600">Overview of your voice agent performance</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {cards.map((card) => (
          <div key={card.title} className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">{card.title}</p>
                <p className="text-3xl font-bold text-gray-900 mt-2">{card.value}</p>
              </div>
              <div className={`w-12 h-12 ${card.color} rounded-lg flex items-center justify-center text-2xl`}>
                {card.icon}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Session Types */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Session Types</h3>
        <div className="space-y-4">
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-gray-600">Voice Sessions</span>
              <span className="font-medium">{stats?.voice_sessions || 0}</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-primary-500 h-2 rounded-full"
                style={{
                  width: `${((stats?.voice_sessions || 0) / (stats?.total_sessions || 1)) * 100}%`
                }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-gray-600">Text Sessions</span>
              <span className="font-medium">{stats?.text_sessions || 0}</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-purple-500 h-2 rounded-full"
                style={{
                  width: `${((stats?.text_sessions || 0) / (stats?.total_sessions || 1)) * 100}%`
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
