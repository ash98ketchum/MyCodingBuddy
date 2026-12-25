// backend/src/socket.ts
import { Server as SocketIOServer } from 'socket.io';
import { Server as HttpServer } from 'http';
import { createAdapter } from '@socket.io/redis-adapter';
import { Emitter } from '@socket.io/redis-emitter';
import { config } from './config';
import prisma from './config/database';
import { createPubSubClient } from './config/redis';
import { JwtPayload, verifyToken } from './utils/jwt';

interface SocketBroadcaster {
    to(room: string): { emit(event: string, ...args: any[]): unknown };
    emit(event: string, ...args: any[]): unknown;
}

let io: SocketBroadcaster | null = null;

const canViewSubmission = async (user: JwtPayload | undefined, submissionId: unknown) => {
    if (!user || typeof submissionId !== 'string') return false;
    if (user.role === 'ADMIN') return true;

    const submission = await prisma.submission.findUnique({
        where: { id: submissionId },
        select: { userId: true },
    });
    return submission?.userId === user.userId;
};

export const initSocket = (server: HttpServer, corsOptions: any) => {
    const socketServer = new SocketIOServer(server, {
        cors: corsOptions,
    });
    io = socketServer;

    // Use Redis Adapter for horizontal scaling and external emitters
    if (!config.redis.disabled) {
        socketServer.adapter(createAdapter(createPubSubClient(), createPubSubClient()));
    }

    // Anonymous sockets may watch contests; only submission rooms need a user
    socketServer.use((socket, next) => {
        try {
            socket.data.user = verifyToken(socket.handshake.auth?.token);
        } catch {
            socket.data.user = undefined;
        }
        next();
    });

    socketServer.on('connection', (socket) => {
        console.log(`🔌 Client connected to socket: ${socket.id}`);

        // Frontend will join a room named after their submission ID
        socket.on('join_submission', async (submissionId: string) => {
            try {
                if (!(await canViewSubmission(socket.data.user, submissionId))) {
                    socket.emit('submission:error', { submissionId, message: 'Unauthorized access' });
                    return;
                }
                socket.join(`submission_${submissionId}`);
            } catch (error) {
                console.error('❌ Failed to join submission room:', error);
            }
        });

        // Contest rooms for live leaderboard updates
        socket.on('join_contest', (contestId: string) => {
            const room = `contest_${contestId}`;
            socket.join(room);
            console.log(`🏆 Socket ${socket.id} joined contest room ${room}`);
        });

        socket.on('leave_contest', (contestId: string) => {
            const room = `contest_${contestId}`;
            socket.leave(room);
            console.log(`🏆 Socket ${socket.id} left contest room ${room}`);
        });

        socket.on('disconnect', () => {
            console.log(`🔌 Client disconnected from socket: ${socket.id}`);
        });
    });

    return socketServer;
};

/** For processes without an HTTP server: events reach browsers through the API's Redis adapter. */
export const initSocketEmitter = () => {
    if (!config.redis.disabled) io = new Emitter(createPubSubClient());
};

export const getSocketIO = () => {
    if (!io) {
        console.warn('Socket.io has not been initialized yet.');
    }
    return io;
};
