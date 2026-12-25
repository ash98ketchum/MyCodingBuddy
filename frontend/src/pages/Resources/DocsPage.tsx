import { Link } from 'react-router-dom';

const linkClass = 'text-accent-700 underline';

const DocsPage = () => (
    <div className="min-h-screen bg-background py-16">
        <div className="container-custom max-w-4xl">
            <h1 className="text-4xl font-bold mb-4">Documentation</h1>
            <p className="text-text-secondary mb-10">How to solve problems on CodingBuddy.</p>

            <div className="card p-8 prose">
                <h3 className="!mt-0">Getting started</h3>
                <p>
                    Browse the <Link to="/problems" className={linkClass}>problem set</Link> without an account.
                    To run or submit code, <Link to="/register" className={linkClass}>create an account</Link> or sign in.
                </p>

                <h3>Languages</h3>
                <p>You can use C, C++, Java, JavaScript (Node.js) and Python.</p>

                <h3>Input and output</h3>
                <p>
                    Write a complete program. It reads the input from standard input and prints the answer to standard
                    output. Spaces and line breaks at the end of the output are ignored; everything else must match exactly.
                </p>

                <h3>Run and Submit</h3>
                <ul>
                    <li><strong>Run</strong> in the toolbar checks your code against the sample tests.</li>
                    <li><strong>Run with this input</strong>, in the Testcase tab, runs it on input you type and shows the output.</li>
                    <li><strong>Submit</strong> judges it on all tests. Some tests are hidden, so you only see whether they passed.</li>
                </ul>

                <h3>Limits</h3>
                <p>Each problem page shows its time and memory limits.</p>

                <h3>Your code</h3>
                <p>The editor saves your code in this browser, separately for each problem and language.</p>

                <h3>Contests</h3>
                <p>
                    Register on the <Link to="/contests" className={linkClass}>contest page</Link>, then submit while the
                    contest is running. Still stuck? Try the <Link to="/help" className={linkClass}>Help Center</Link>.
                </p>
            </div>
        </div>
    </div>
);

export default DocsPage;
