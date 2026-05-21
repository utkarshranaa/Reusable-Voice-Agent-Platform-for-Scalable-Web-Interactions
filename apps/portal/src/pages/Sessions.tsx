import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

interface Session {
  id: string;
  mode: string;
  started_at: string;
  ended_at: string | null;
  resolved: boolean;
  escalated: boolean;
}

export default function Sessions() {
  const [filter, setFilter] = useState<'all' | 'active' | 'resolved'>('all');

  const { data: sessions, isLoading } = useQuery<{ sessions: Session[]; total: number }>({
    queryKey: ['sessions', filter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filter === 'resolved') params.append('resolved', 'true');
      const response = await fetch(`/api/v1/sessions?${params}`);
      if (!response.ok) throw new Error('Failed to fetch sessions');
      return response.json();
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Sessions</h2>
        <p className="text-gray-600">View and manage conversation sessions</p>
      </div>

      {/* Filters */}
      <div className="flex gap-2">
        <button
          onClick={() => setFilter('all')}
          className={`px-4 py-2 rounded-md ${
            filter === 'all'
              ? 'bg-primary-500 text-white'
              : 'bg-white text-gray-700 border hover:bg-gray-50'
          }`}
        >
          All Sessions
        </button>
        <button
          onClick={() => setFilter('active')}
          className={`px-4 py-2 rounded-md ${
            filter === 'active'
              ? 'bg-primary-500 text-white'
              : 'bg-white text-gray-700 border hover:bg-gray-50'
          }`}
        >
          Active
        </button>
        <button
          onClick={() => setFilter('resolved')}
          className={`px-4 py-2 rounded-md ${
            filter === 'resolved'
              ? 'bg-primary-500 text-white'
              : 'bg-white text-gray-700 border hover:bg-gray-50'
          }`}
        >
          Resolved
        </button>
      </div>

      {/* Sessions List */}
      <div className="bg-white rounded-lg shadow">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Session ID
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Mode
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Started
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {isLoading ? (
                <tr>
                  <td colSpan={4} className="px-6 py-4 text-center text-gray-500">
                    Loading...
                  </td>
                </tr>
              ) : sessions?.sessions.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-4 text-center text-gray-500">
                    No sessions found.
                  </td>
                </tr>
              ) : (
                sessions?.sessions.map((session) => (
                  <tr key={session.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-900">
                      {session.id.slice(0, 8)}...
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <span className={`px-2 py-1 rounded text-xs ${
                        session.mode === 'voice'
                          ? 'bg-purple-100 text-purple-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}>
                        {session.mode}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(session.started_at).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <div className="flex gap-1">
                        {session.ended_at === null && (
                          <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs">
                            Active
                          </span>
                        )}
                        {session.resolved && (
                          <span className="px-2 py-1 bg-emerald-100 text-emerald-700 rounded text-xs">
                            Resolved
                          </span>
                        )}
                        {session.escalated && (
                          <span className="px-2 py-1 bg-amber-100 text-amber-700 rounded text-xs">
                            Escalated
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
