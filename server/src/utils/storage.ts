import fs from 'fs-extra';
import path from 'path';
import { SyncConfig, SyncState, SyncRecord, ConflictFile } from '../types';

const DATA_DIR = path.join(process.cwd(), 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'sync-config.json');
const STATE_FILE = path.join(DATA_DIR, 'sync-state.json');
const RECORDS_FILE = path.join(DATA_DIR, 'sync-records.json');
const CONFLICTS_FILE = path.join(DATA_DIR, 'conflicts.json');

export async function initStorage(): Promise<void> {
  await fs.ensureDir(DATA_DIR);
  
  if (!await fs.pathExists(CONFIG_FILE)) {
    const defaultConfig: SyncConfig = {
      sourceDir: path.join(process.cwd(), 'sync-source'),
      targetDir: path.join(process.cwd(), 'sync-target'),
      syncInterval: 5000,
      ignoredPatterns: ['node_modules', '.git', '*.tmp', '*.log'],
      autoResolve: false,
      conflictStrategy: 'manual',
      conflictAutoResolveRules: [
        { extension: '.js', strategy: 'source', description: '代码文件：开发机是权威来源' },
        { extension: '.ts', strategy: 'source', description: '代码文件：开发机是权威来源' },
        { extension: '.md', strategy: 'latest', description: '文档文件：基于修改时间自动采用较新版本' },
        { extension: '.txt', strategy: 'latest', description: '文档文件：基于修改时间自动采用较新版本' },
        { extension: '.log', strategy: 'larger', description: '日志文件：采用较大文件因为更新的日志通常更大' },
        { extension: '.json', strategy: 'latest', description: '配置文件：基于修改时间自动采用较新版本' },
        { extension: '.yml', strategy: 'latest', description: '配置文件：基于修改时间自动采用较新版本' },
        { extension: '.yaml', strategy: 'latest', description: '配置文件：基于修改时间自动采用较新版本' }
      ]
    };
    await fs.writeJson(CONFIG_FILE, defaultConfig, { spaces: 2 });
  }

  if (!await fs.pathExists(STATE_FILE)) {
    const defaultState: SyncState = {
      lastSyncTime: 0,
      files: {}
    };
    await fs.writeJson(STATE_FILE, defaultState, { spaces: 2 });
  }

  if (!await fs.pathExists(RECORDS_FILE)) {
    await fs.writeJson(RECORDS_FILE, [], { spaces: 2 });
  }

  if (!await fs.pathExists(CONFLICTS_FILE)) {
    await fs.writeJson(CONFLICTS_FILE, [], { spaces: 2 });
  }

  const config = await getConfig();
  await fs.ensureDir(config.sourceDir);
  await fs.ensureDir(config.targetDir);
}

export async function getConfig(): Promise<SyncConfig> {
  return fs.readJson(CONFIG_FILE);
}

export async function saveConfig(config: SyncConfig): Promise<void> {
  await fs.writeJson(CONFIG_FILE, config, { spaces: 2 });
}

export async function getSyncState(): Promise<SyncState> {
  return fs.readJson(STATE_FILE);
}

export async function saveSyncState(state: SyncState): Promise<void> {
  await fs.writeJson(STATE_FILE, state, { spaces: 2 });
}

export async function getSyncRecords(): Promise<SyncRecord[]> {
  return fs.readJson(RECORDS_FILE);
}

export async function addSyncRecord(record: SyncRecord): Promise<void> {
  const records = await getSyncRecords();
  records.unshift(record);
  const recentRecords = records.slice(0, 100);
  await fs.writeJson(RECORDS_FILE, recentRecords, { spaces: 2 });
}

export async function getConflicts(): Promise<ConflictFile[]> {
  return fs.readJson(CONFLICTS_FILE);
}

export async function saveConflicts(conflicts: ConflictFile[]): Promise<void> {
  await fs.writeJson(CONFLICTS_FILE, conflicts, { spaces: 2 });
}

export async function addConflict(conflict: ConflictFile): Promise<void> {
  const conflicts = await getConflicts();
  const existingIndex = conflicts.findIndex(c => c.filePath === conflict.filePath && !c.resolved);
  if (existingIndex >= 0) {
    conflicts[existingIndex] = conflict;
  } else {
    conflicts.push(conflict);
  }
  await saveConflicts(conflicts);
}

export async function resolveConflict(conflictId: string, resolution: 'source' | 'target' | 'merge', mergedContent?: string): Promise<void> {
  const conflicts = await getConflicts();
  const index = conflicts.findIndex(c => c.id === conflictId);
  if (index >= 0) {
    conflicts[index].resolved = true;
    conflicts[index].resolution = resolution;
    conflicts[index].resolvedAt = Date.now();
    await saveConflicts(conflicts);
  }
}
