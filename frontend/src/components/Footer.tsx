// frontend/src/components/Footer.tsx
import { Link } from 'react-router-dom';
import { Code2 } from 'lucide-react';

const Footer = () => {
    const currentYear = new Date().getFullYear();

    const footerLinks = {
        platform: [
            { name: 'Problems', path: '/problems' },
            { name: 'Contests', path: '/contests' },
            { name: 'Discuss', path: '/discuss' },
            { name: 'Leaderboard', path: '/leaderboard' },
            { name: 'About', path: '/about' },
        ],
        resources: [
            { name: 'Documentation', path: '/docs' },
            { name: 'Support Us', path: '/support-us' },
        ],
        support: [
            { name: 'Help Center', path: '/help' },
            { name: 'Contact Us', path: '/contact' },
            { name: 'Report Bug', path: '/report' },
            { name: 'Feature Request', path: '/feature-request' },
        ],
        legal: [
            { name: 'Terms of Service', path: '/terms' },
            { name: 'Privacy Policy', path: '/privacy' },
            { name: 'Code of Conduct', path: '/code-of-conduct' },
            { name: 'License', path: '/license' },
        ],
    };

    return (
        <footer className="bg-white dark:bg-dark-900 border-t border-gray-200 dark:border-dark-700 mt-auto">
            <div className="container-custom py-12">
                {/* Main Footer Content */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 mb-8">
                    {/* Brand Section */}
                    <div className="lg:col-span-1">
                        <Link to="/" className="inline-flex items-center gap-2 mb-4">
                            <Code2 className="text-accent" size={28} />
                            <span className="text-xl font-bold bg-gradient-to-r from-accent to-secondary bg-clip-text text-transparent">
                                CodingBuddy
                            </span>
                        </Link>
                        <p className="text-sm text-text-secondary mb-4">
                            Practice coding problems, join contests and talk through solutions.
                        </p>
                    </div>

                    {/* Platform Links */}
                    <div>
                        <h3 className="font-semibold text-text-primary mb-4">Platform</h3>
                        <ul className="space-y-2">
                            {footerLinks.platform.map((link) => (
                                <li key={link.name}>
                                    <Link
                                        to={link.path}
                                        className="text-sm text-text-secondary hover:text-accent transition-colors"
                                    >
                                        {link.name}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Resources Links */}
                    <div>
                        <h3 className="font-semibold text-text-primary mb-4">Resources</h3>
                        <ul className="space-y-2">
                            {footerLinks.resources.map((link) => (
                                <li key={link.name}>
                                    <Link
                                        to={link.path}
                                        className="text-sm text-text-secondary hover:text-accent transition-colors"
                                    >
                                        {link.name}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Support Links */}
                    <div>
                        <h3 className="font-semibold text-text-primary mb-4">Support</h3>
                        <ul className="space-y-2">
                            {footerLinks.support.map((link) => (
                                <li key={link.name}>
                                    <Link
                                        to={link.path}
                                        className="text-sm text-text-secondary hover:text-accent transition-colors"
                                    >
                                        {link.name}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Legal Links */}
                    <div>
                        <h3 className="font-semibold text-text-primary mb-4">Legal</h3>
                        <ul className="space-y-2">
                            {footerLinks.legal.map((link) => (
                                <li key={link.name}>
                                    <Link
                                        to={link.path}
                                        className="text-sm text-text-secondary hover:text-accent transition-colors"
                                    >
                                        {link.name}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                {/* Bottom Bar */}
                <div className="flex flex-col sm:flex-row justify-between items-center gap-4 pt-6 border-t border-gray-200 text-sm text-text-secondary">
                    <p>
                        © {currentYear} CodingBuddy. All rights reserved.
                    </p>
                    <p>
                        Empowering developers to code better, faster, stronger.
                    </p>
                </div>
            </div>
        </footer>
    );
};

export default Footer;
