// backend/prisma/seed-problems.ts
import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { problemMetadata } from './problem-metadata';

const prisma = new PrismaClient();
const PROBLEMS_DIR = path.join(__dirname, '../problems');
const CASE_SEPARATOR = '[[[CASE_SEPARATOR]]]';

const readFile = (slug: string, file: string) =>
    fs.readFileSync(path.join(PROBLEMS_DIR, slug, file), 'utf8').replace(/\r\n/g, '\n').trim();

const readCases = (slug: string, inputFile: string, outputFile: string) => {
    const inputs = readFile(slug, inputFile).split(CASE_SEPARATOR).map((s) => s.trim());
    const outputs = readFile(slug, outputFile).split(CASE_SEPARATOR).map((s) => s.trim());

    if (inputs.length !== outputs.length) {
        throw new Error(`${inputFile} has ${inputs.length} cases but ${outputFile} has ${outputs.length}`);
    }
    return inputs.map((input, i) => ({ input, expectedOutput: outputs[i] }));
};

async function seedProblem(slug: string, createdById: string) {
    const metadata = problemMetadata[slug];
    if (!metadata) throw new Error('No entry in problem-metadata.ts');

    const title = readFile(slug, 'problem-name.txt');
    if (!title) throw new Error('problem-name.txt is empty');

    const samples = readCases(slug, 'sample-input.txt', 'sample-output.txt');
    const hidden = readCases(slug, 'input.txt', 'output.txt');

    // Stats, limits, pricing and the creator are left alone on existing problems
    const content = {
        title,
        description: readFile(slug, 'problem-statement.txt'),
        constraints: readFile(slug, 'constraints.txt'),
        sampleInput: samples[0].input,
        sampleOutput: samples[0].expectedOutput,
        ...metadata,
    };
    const testCases = [
        ...samples.map((testCase) => ({ ...testCase, isSample: true, isHidden: false })),
        ...hidden.map((testCase) => ({ ...testCase, isSample: false, isHidden: true })),
    ];

    await prisma.$transaction(async (tx) => {
        const problem = await tx.problem.upsert({
            where: { slug },
            update: content,
            create: { ...content, slug, createdById },
        });
        await tx.testCase.deleteMany({ where: { problemId: problem.id } });
        await tx.testCase.createMany({
            data: testCases.map((testCase) => ({ ...testCase, problemId: problem.id })),
        });
    });
}

async function main() {
    const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' } });
    if (!admin) {
        throw new Error('No admin user found. Set ADMIN_EMAIL and ADMIN_PASSWORD, then run: npx tsx prisma/seed-admin.ts');
    }

    const slugs = fs.readdirSync(PROBLEMS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name);
    const failed: string[] = [];

    console.log(`🌱 Seeding ${slugs.length} problems...`);
    for (const slug of slugs) {
        try {
            await seedProblem(slug, admin.id);
        } catch (error: any) {
            failed.push(slug);
            console.error(`❌ ${slug}: ${error.message}`);
        }
    }

    console.log(`✅ Seeded ${slugs.length - failed.length} of ${slugs.length} problems`);
    if (failed.length > 0) process.exitCode = 1;
}

main()
    .catch((e) => {
        console.error('❌ Error seeding problems:', e.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
