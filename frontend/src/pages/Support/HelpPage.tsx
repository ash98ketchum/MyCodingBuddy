// frontend/src/pages/Support/HelpPage.tsx
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Search, ChevronDown, ChevronUp } from 'lucide-react';

const HelpPage = () => {
    const [searchQuery, setSearchQuery] = useState('');
    const [openIndex, setOpenIndex] = useState<number | null>(null);

    const faqs = [
        {
            question: "How do I start solving problems?",
            answer: "Navigate to the Problems page, browse through the list, and click on any problem that interests you. You can read a problem without an account; sign in to run and submit code."
        },
        {
            question: "What programming languages are supported?",
            answer: "You can write solutions in C, C++, Java, JavaScript and Python."
        },
        {
            question: "How is the leaderboard calculated?",
            answer: "The leaderboard is sorted by rating. Your rating changes when you solve a problem for the first time and after rated contests."
        },
        {
            question: "Can I discuss solutions with others?",
            answer: "Yes. Open Discuss to start a thread or reply to one. Please don't share solutions to a contest while it is running."
        },
        {
            question: "How does my rating work?",
            answer: "Everyone starts from 1200. Solving a problem for the first time raises your rating, and harder problems raise it more. Solving it again changes nothing, and neither does solving it after opening its solution. Rated contests can move your rating up or down. A contest is only rated if its problems were not public before it started; the others are marked Unrated."
        },
        {
            question: "How do contests work?",
            answer: "Open Contests, pick one and register. You can join before it starts or while it is running. The problems unlock at the start time, and the standings show how everyone is doing."
        },
        {
            question: "How are contests scored?",
            answer: "You earn a problem's points when you solve it, plus 10% if you solve it in the first quarter of the contest. Each wrong attempt before solving costs 5 points. Ties are broken by penalty: the minutes you took plus 10 for each wrong attempt."
        },
        {
            question: "Why can't I submit a problem from the problem list during a contest?",
            answer: "While a contest is running, its problems can only be submitted from the contest page. You can practise them freely once it is over."
        },
        {
            question: "What is the difference between Run and Submit?",
            answer: "Run tries your code on the sample tests, or on your own input, and is never counted. Submit checks your code against every test, including hidden ones, and counts towards your progress."
        },
        {
            question: "Why is my code marked wrong when it looks right?",
            answer: "Your program must read the input from stdin and print only the answer, in the same format as the example. Remove any extra text such as 'Enter a number:' and check the edge cases in the constraints."
        },
        {
            question: "I forgot my password. What do I do?",
            answer: "Choose 'Forgot password?' on the sign-in page and enter your email address. The link we send works once and expires after 30 minutes."
        },
        {
            question: "How do I confirm my email address?",
            answer: "Open the link we email you when you sign up, while signed in to your account. It expires after 24 hours. You need a confirmed address to post in Discuss and to join contests, but not to solve problems. You can ask for a new link in the reminder at the top of the page. Check your spam folder if nothing arrives."
        },
        {
            question: "How do I change my password?",
            answer: "Open your profile and choose 'Change password'. If you signed up with Google or GitHub, use 'Forgot password?' on the sign-in page to create one."
        },
        {
            question: "What can other people see about me?",
            answer: "Your username, rating, solved problems, activity calendar and public contest results. 'About you', country and college or company appear only if you tick 'Show these on my public page' in your profile. Your full name, email address and code are never shown to other users."
        },
        {
            question: "Can I change my username or delete my account?",
            answer: "Yes. Open your profile. 'Edit profile' changes your username, and 'Delete account' removes your account with your submissions, contest results and posts. Deleting cannot be undone."
        },
        {
            question: "How do I know when someone replies to me?",
            answer: "The bell at the top of the page shows new comments on your discussions and replies to your comments. It also reminds you an hour before a contest you registered for."
        },
        {
            question: "How do I report a bug?",
            answer: "You can report bugs using the 'Report Bug' link in the footer. Please provide as much detail as possible to help us reproduce and fix the issue."
        }
    ];

    const filteredFaqs = faqs.filter(faq =>
        faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
        faq.answer.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="min-h-screen bg-background py-16">
            <div className="container-custom max-w-4xl">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-center mb-12"
                >
                    <h1 className="text-4xl font-bold mb-4">Help Center</h1>
                    <p className="text-text-secondary mb-8">
                        Find answers to common questions and learn how to use CodingBuddy.
                    </p>

                    <div className="max-w-xl mx-auto relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={20} />
                        <input
                            type="search"
                            aria-label="Search help"
                            placeholder="Search for help..."
                            value={searchQuery}
                            onChange={(e) => { setSearchQuery(e.target.value); setOpenIndex(null); }}
                            className="w-full pl-10 pr-4 py-3 rounded-xl border border-input bg-background focus:ring-2 focus:ring-accent focus:outline-none"
                        />
                    </div>
                </motion.div>

                <div className="space-y-4">
                    {filteredFaqs.map((faq, index) => (
                        <motion.div
                            key={index}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.05 }}
                            className="bg-card-bg border border-border rounded-xl overflow-hidden"
                        >
                            <button
                                onClick={() => setOpenIndex(openIndex === index ? null : index)}
                                aria-expanded={openIndex === index}
                                className="w-full flex items-center justify-between p-6 text-left hover:bg-accent/5 transition-colors"
                            >
                                <span className="font-semibold text-lg">{faq.question}</span>
                                {openIndex === index ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                            </button>
                            {openIndex === index && (
                                <div className="px-6 pb-6 text-text-secondary">
                                    {faq.answer}
                                </div>
                            )}
                        </motion.div>
                    ))}

                    {filteredFaqs.length === 0 && (
                        <div className="text-center py-12 text-text-secondary">
                            No results found for "{searchQuery}"
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default HelpPage;
