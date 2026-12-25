import { adminApi } from './adminAuthApi';

export interface Program {
    id: string;
    name: string;
    description: string | null;
    startDate: string | null;
    isActive: boolean;
    _count: { students: number; assignments: number };
}

export interface ProgramDetail extends Program {
    students: { id: string; name: string; email: string; assigned: number; completed: number }[];
}

export const programAdminApi = {
    // These two endpoints return the value itself, without a { success, data } wrapper
    getPrograms: (): Promise<Program[]> => adminApi.api.get('/admin/program/list'),

    getProgram: (id: string): Promise<ProgramDetail> =>
        adminApi.api.get(`/admin/program/details/${encodeURIComponent(id)}`),

    createProgram: async (payload: { name: string; startDate: string }): Promise<Program> => {
        const response = await adminApi.api.post('/admin/program/create', payload);
        return response.data;
    },

    getBloomFilter: async () => {
        // adminApi is an Axios instance, it relies on its interceptors to return response.data
        const response = await adminApi.api.get('/admin/program/bloom');
        return response.data;
    },

    verifyStudent: async (email: string) => {
        const response = await adminApi.api.get('/admin/program/students/verify', { params: { email } });
        return response.data;
    },

    getProblems: async () => {
        const response = await adminApi.api.get('/admin/program/problems');
        return response.data;
    },

    assignProblem: (payload: { studentId: string; problemId: string }): Promise<{ message: string }> =>
        adminApi.api.post('/admin/program/assign', payload)
};
