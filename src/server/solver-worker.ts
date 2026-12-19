import { parentPort, workerData } from 'node:worker_threads'
import { solve } from '../domain/solver.ts'
parentPort!.postMessage(solve(workerData.model,workerData.previous,workerData.locks,workerData.seed))
