import React from 'react';
import { ShieldOff } from 'lucide-react';
import { useCollegeDashboardStore } from '../../../store/collegeDashboardStore';

export const CollegeIntegrityPanel: React.FC = () => {
    const { integrity, isLoading } = useCollegeDashboardStore();

    if (isLoading || !integrity) return null;

    return (
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-4">
                <ShieldOff className="w-5 h-5 text-gray-400" />
                Integrity
            </h3>
            <ul className="space-y-3">
                {integrity.signals.map((signal) => (
                    <li key={signal} className="flex justify-between p-3 bg-gray-50 rounded-xl text-sm">
                        <span className="font-medium text-gray-700">{signal}</span>
                        <span className="text-gray-500">Not tracked</span>
                    </li>
                ))}
            </ul>
            <p className="mt-4 text-sm text-gray-500">
                MyCodingBuddy does not record these signals, so it cannot say whether work was done honestly.
            </p>
        </div>
    );
};
