import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, MailX, XCircle } from 'lucide-react';
import { Button } from '@/components/ui';
import api from '../services/api';

const OptOutPage: React.FC = () => {
    const { token = '' } = useParams<{ token: string }>();
    const [status, setStatus] = useState<'confirm' | 'sending' | 'success' | 'error'>('confirm');
    const [message, setMessage] = useState('');

    const handleOptOut = async () => {
        setStatus('sending');
        try {
            const response = await api.optOutOfProgram(token);
            setStatus('success');
            setMessage(response.message);
        } catch (error: any) {
            setStatus('error');
            setMessage(error.response?.data?.message || 'We could not reach the server. Please try again.');
        }
    };

    const asking = status === 'confirm' || status === 'sending';

    return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8 text-center" aria-live="polite">
                {asking && <MailX className="w-16 h-16 mx-auto mb-6 text-accent" />}
                {status === 'success' && <CheckCircle2 className="w-16 h-16 mx-auto mb-6 text-green-500" />}
                {status === 'error' && <XCircle className="w-16 h-16 mx-auto mb-6 text-red-500" />}

                <h1 className="text-2xl font-bold text-gray-900 mb-2">
                    {asking ? 'Leave this program?' : status === 'success' ? "You're out of the program" : 'Opt-out failed'}
                </h1>
                <p className="text-gray-600 mb-8">
                    {asking
                        ? 'You will stop getting assignment emails, and the program can no longer see your activity. Your MyCodingBuddy account, if you have one, stays as it is.'
                        : message}
                </p>

                {status !== 'success' && (
                    <Button className="w-full" loading={status === 'sending'} onClick={handleOptOut}>
                        {status === 'error' ? 'Try again' : 'Yes, opt me out'}
                    </Button>
                )}
                <Link to="/" className="inline-block mt-4 text-sm text-gray-600 hover:underline">
                    {asking ? 'No, keep me enrolled' : 'Go to the homepage'}
                </Link>
            </div>
        </div>
    );
};

export default OptOutPage;
