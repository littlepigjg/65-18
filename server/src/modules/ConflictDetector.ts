import { v4 as uuidv4 } from 'uuid';
import { ConflictFile, FileState, SyncState, SyncConfig } from '../types';
import { getConfig, addConflict, getConflicts } from '../utils/storage';
import { ConflictAutoResolver, AutoResolveResult } from './ConflictAutoResolver';

export interface ConflictProcessingResult {
  allConflicts: ConflictFile[];
  autoResolved: ConflictFile[];
  needsManual: ConflictFile[];
  autoResolveResults: Map<string, AutoResolveResult>;
}

export class ConflictDetector {
  static detectConflicts(
    sourceFiles: FileState[],
    targetFiles: FileState[],
    syncState: SyncState
  ): ConflictFile[] {
    const conflicts: ConflictFile[] = [];
    const sourceFileMap = new Map(sourceFiles.map(f => [f.path, f]));
    const targetFileMap = new Map(targetFiles.map(f => [f.path, f]));

    const allPaths = new Set([
      ...sourceFiles.map(f => f.path),
      ...targetFiles.map(f => f.path)
    ]);

    for (const filePath of allPaths) {
      const sourceFile = sourceFileMap.get(filePath);
      const targetFile = targetFileMap.get(filePath);
      const lastKnownState = syncState.files[filePath];

      const conflict = this.checkConflict(filePath, sourceFile, targetFile, lastKnownState);
      if (conflict) {
        conflicts.push(conflict);
      }
    }

    return conflicts;
  }

  static async detectAndProcessConflicts(
    sourceFiles: FileState[],
    targetFiles: FileState[],
    syncState: SyncState,
    config: SyncConfig
  ): Promise<ConflictProcessingResult> {
    const allConflicts = this.detectConflicts(sourceFiles, targetFiles, syncState);
    const autoResolveResults = new Map<string, AutoResolveResult>();
    const autoResolved: ConflictFile[] = [];
    const needsManual: ConflictFile[] = [];

    for (const conflict of allConflicts) {
      const result = ConflictAutoResolver.tryAutoResolve(conflict, config);
      autoResolveResults.set(conflict.id, result);

      if (result.canResolve && result.resolution) {
        autoResolved.push(conflict);
      } else {
        needsManual.push(conflict);
      }
    }

    return {
      allConflicts,
      autoResolved,
      needsManual,
      autoResolveResults
    };
  }

  private static checkConflict(
    filePath: string,
    sourceFile: FileState | undefined,
    targetFile: FileState | undefined,
    lastKnownState: FileState | undefined
  ): ConflictFile | null {
    if (!sourceFile || !targetFile) {
      return null;
    }

    if (sourceFile.hash === targetFile.hash) {
      return null;
    }

    const sourceChanged = !lastKnownState || sourceFile.hash !== lastKnownState.hash;
    const targetChanged = !lastKnownState || targetFile.hash !== lastKnownState.hash;

    if (sourceChanged && targetChanged) {
      return {
        id: uuidv4(),
        filePath,
        sourceVersion: sourceFile,
        targetVersion: targetFile,
        detectedAt: Date.now(),
        resolved: false
      };
    }

    return null;
  }

  static async saveConflicts(conflicts: ConflictFile[]): Promise<void> {
    for (const conflict of conflicts) {
      await addConflict(conflict);
    }
  }

  static async getUnresolvedConflicts(): Promise<ConflictFile[]> {
    const conflicts = await getConflicts();
    return conflicts.filter(c => !c.resolved);
  }

  static async getAllConflictPaths(): Promise<Set<string>> {
    const conflicts = await this.getUnresolvedConflicts();
    return new Set(conflicts.map(c => c.filePath));
  }

  static async isPathInConflict(filePath: string): Promise<boolean> {
    const paths = await this.getAllConflictPaths();
    return paths.has(filePath);
  }

  static async getConflictById(conflictId: string): Promise<ConflictFile | undefined> {
    const conflicts = await getConflicts();
    return conflicts.find(c => c.id === conflictId);
  }
}
