import React from 'react';
import { Link } from 'react-router-dom';
import { LogIn } from 'lucide-react';

const SignInPrompt: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#1E2229] border border-[#FFB22C]/30 rounded-lg">
        <p className="text-sm text-gray-200">{children}</p>
        <div className="flex items-center gap-3 text-sm font-medium">
            <Link to="/register" className="text-gray-300 hover:text-white">Create account</Link>
            <Link to="/login" className="flex items-center gap-1.5 px-3 py-1.5 bg-accent hover:bg-accent-hover text-black rounded-lg">
                <LogIn size={14} />Sign in
            </Link>
        </div>
    </div>
);

export default SignInPrompt;
