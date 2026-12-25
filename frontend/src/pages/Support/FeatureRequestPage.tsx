// frontend/src/pages/Support/FeatureRequestPage.tsx
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Lightbulb, Plus } from 'lucide-react';
import { Button } from '@/components/ui';
import api from '@/services/api';
import toast from 'react-hot-toast';

const FeatureRequestPage = () => {
    const [loading, setLoading] = useState(false);
    const [request, setRequest] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            await api.sendSupportRequest('feature-request', { request });
            toast.success('Feature request sent. Thanks for the idea!');
            setRequest('');
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Could not reach the server. Your text is still here, please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-background py-16">
            <div className="container-custom max-w-3xl">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-center mb-12"
                >
                    <div className="inline-block p-4 rounded-full bg-yellow-500/10 text-yellow-500 mb-6">
                        <Lightbulb size={40} />
                    </div>
                    <h1 className="text-4xl font-bold mb-4">Feature Requests</h1>
                    <p className="text-text-secondary">
                        Help us shape the future of CodingBuddy. What should we build next?
                    </p>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="card p-8"
                >
                    <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-4">
                        <input
                            type="text"
                            required
                            aria-label="Your idea"
                            placeholder="I wish CodingBuddy had..."
                            value={request}
                            onChange={e => setRequest(e.target.value)}
                            className="flex-1 px-4 py-3 rounded-lg border border-input bg-background focus:ring-2 focus:ring-accent focus:outline-none"
                        />
                        <Button
                            loading={loading}
                            type="submit"
                            variant="primary"
                            icon={<Plus size={18} />}
                        >
                            Suggest
                        </Button>
                    </form>
                </motion.div>
            </div>
        </div>
    );
};

export default FeatureRequestPage;
