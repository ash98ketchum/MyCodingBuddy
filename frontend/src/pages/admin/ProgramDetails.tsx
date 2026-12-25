import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileSpreadsheet, FilePlus, School } from 'lucide-react';
import { CollegeInvitationsList } from '@/components/admin/college/CollegeInvitationsList';
import { PageSkeleton } from '@/components/PageSkeletons';
import { LoadError } from '@/components/ui';
import { programAdminApi, ProgramDetail } from '@/services/programAdminApi';

const linkClass = 'flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50';

const ProgramDetails: React.FC = () => {
    const { id = '' } = useParams<{ id: string }>();
    const [program, setProgram] = useState<ProgramDetail | null>(null);
    const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'failed'>('loading');

    const fetchDetails = useCallback(async () => {
        try {
            setProgram(await programAdminApi.getProgram(id));
            setStatus('ready');
        } catch (error: any) {
            setStatus(error.response?.status === 404 ? 'missing' : 'failed');
        }
    }, [id]);

    useEffect(() => {
        setStatus('loading');
        fetchDetails();
    }, [fetchDetails]);

    if (status === 'loading') {
        return <PageSkeleton />;
    }
    if (status === 'failed') {
        return (
            <LoadError title="Could not load this program" onRetry={fetchDetails}>
                <Link to="/admin/programs" className="text-accent-700 hover:underline">All programs</Link>
            </LoadError>
        );
    }
    if (!program) {
        return (
            <div className="py-20 text-center">
                <p className="mb-4 text-lg font-semibold text-gray-900">
                    Program not found
                </p>
                <Link to="/admin/programs" className="block mt-4 text-accent-700 hover:underline">All programs</Link>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto space-y-6">
            <Link to="/admin/programs" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900">
                <ArrowLeft className="w-4 h-4" /> All programs
            </Link>

            <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">{program.name}</h1>
                    <p className="text-sm text-gray-500 mt-1">
                        {program.id} · {program.startDate ? `Starts ${new Date(program.startDate).toLocaleDateString()}` : 'No start date'}
                    </p>
                    {program.description && <p className="text-gray-600 mt-2">{program.description}</p>}
                    <p className="text-gray-500 mt-2 font-medium">
                        {program._count.students} students · {program._count.assignments} assignments
                    </p>
                </div>
                <div className="flex flex-wrap gap-3">
                    <Link to={`/admin/college/${program.id}`} className={linkClass}><School className="w-4 h-4" /> Analytics</Link>
                    <Link to="/admin/program/assign" className={linkClass}><FilePlus className="w-4 h-4" /> Assign problem</Link>
                    <Link to="/admin/reports/eod" className={linkClass}><FileSpreadsheet className="w-4 h-4" /> EOD report</Link>
                </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                <h2 className="text-xl font-bold text-gray-900 mb-4">Students</h2>
                {program.students.length === 0 ? (
                    <p className="py-6 text-center text-gray-500">No students yet. Invite some below.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-50 text-gray-700 uppercase text-xs font-semibold">
                                <tr>
                                    <th className="px-4 py-3">Name</th>
                                    <th className="px-4 py-3">Email</th>
                                    <th className="px-4 py-3 text-right">Solved / assigned</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {program.students.map((student) => (
                                    <tr key={student.id}>
                                        <td className="px-4 py-3 font-medium text-gray-900">{student.name}</td>
                                        <td className="px-4 py-3 text-gray-500">{student.email}</td>
                                        <td className="px-4 py-3 text-right text-gray-900">{student.completed} / {student.assigned}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <CollegeInvitationsList collegeId={program.id} onInvited={fetchDetails} />
        </div>
    );
};

export default ProgramDetails;
