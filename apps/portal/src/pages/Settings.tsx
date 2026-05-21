import { useState } from 'react';

export default function Settings() {
  const [persona, setPersona] = useState({
    name: 'Aria',
    tone: 'professional' as 'professional' | 'friendly' | 'concise',
    voiceId: '',
  });

  const [escalation, setEscalation] = useState({
    confidenceThreshold: 0.4,
    destination: 'webhook' as 'webhook' | 'email',
    webhookUrl: '',
    emailTo: '',
  });

  const [apiKey, setApiKey] = useState('va_********************');

  const handleSave = () => {
    // Save settings
    console.log('Saving settings:', { persona, escalation });
    alert('Settings saved successfully!');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Settings</h2>
        <p className="text-gray-600">Configure your voice agent</p>
      </div>

      {/* Persona Settings */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Persona</h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Agent Name
            </label>
            <input
              type="text"
              value={persona.name}
              onChange={(e) => setPersona({ ...persona, name: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Tone
            </label>
            <select
              value={persona.tone}
              onChange={(e) => setPersona({ ...persona, tone: e.target.value as any })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="professional">Professional</option>
              <option value="friendly">Friendly</option>
              <option value="concise">Concise</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Voice ID
            </label>
            <input
              type="text"
              value={persona.voiceId}
              onChange={(e) => setPersona({ ...persona, voiceId: e.target.value })}
              placeholder="ElevenLabs voice ID (optional)"
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
            <p className="text-sm text-gray-500 mt-1">
              Leave empty to use the default voice
            </p>
          </div>
        </div>
      </div>

      {/* Escalation Settings */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Escalation Rules</h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Confidence Threshold
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="1"
              value={escalation.confidenceThreshold}
              onChange={(e) => setEscalation({ ...escalation, confidenceThreshold: parseFloat(e.target.value) })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
            <p className="text-sm text-gray-500 mt-1">
              Escalate when confidence drops below this level
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Escalation Destination
            </label>
            <select
              value={escalation.destination}
              onChange={(e) => setEscalation({ ...escalation, destination: e.target.value as any })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="webhook">Webhook</option>
              <option value="email">Email</option>
            </select>
          </div>
          {escalation.destination === 'webhook' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Webhook URL
              </label>
              <input
                type="url"
                value={escalation.webhookUrl}
                onChange={(e) => setEscalation({ ...escalation, webhookUrl: e.target.value })}
                placeholder="https://your-domain.com/webhook"
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
          )}
          {escalation.destination === 'email' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email To
              </label>
              <input
                type="email"
                value={escalation.emailTo}
                onChange={(e) => setEscalation({ ...escalation, emailTo: e.target.value })}
                placeholder="support@your-domain.com"
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
          )}
        </div>
      </div>

      {/* API Key */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">API Key</h3>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Your API Key
          </label>
          <div className="flex gap-2">
            <input
              type="password"
              value={apiKey}
              readOnly
              className="flex-1 px-3 py-2 border border-gray-300 rounded-md bg-gray-50"
            />
            <button
              onClick={() => alert('API key copied to clipboard!')}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200"
            >
              Copy
            </button>
            <button
              onClick={() => {
                if (confirm('Are you sure you want to regenerate your API key?')) {
                  alert('API key regenerated!');
                }
              }}
              className="px-4 py-2 bg-red-100 text-red-700 rounded-md hover:bg-red-200"
            >
              Regenerate
            </button>
          </div>
        </div>
      </div>

      {/* Save Button */}
      <div className="flex justify-end">
        <button
          onClick={handleSave}
          className="px-6 py-2 bg-primary-500 text-white rounded-md hover:bg-primary-600"
        >
          Save Settings
        </button>
      </div>
    </div>
  );
}
