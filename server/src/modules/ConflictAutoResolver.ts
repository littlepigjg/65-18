import path from 'path';
import { ConflictFile, ConflictAutoResolveRule, AutoResolveStrategy, SyncConfig } from '../types';

export interface AutoResolveResult {
  canResolve: boolean;
  resolution?: 'source' | 'target';
  strategy?: AutoResolveStrategy;
  matchedRule?: ConflictAutoResolveRule;
  reason?: string;
}

export class ConflictAutoResolver {
  static findMatchingRule(filePath: string, rules: ConflictAutoResolveRule[]): ConflictAutoResolveRule | undefined {
    const ext = path.extname(filePath).toLowerCase();
    
    for (const rule of rules) {
      const ruleExt = rule.extension.toLowerCase();
      if (ruleExt === ext) {
        return rule;
      }
    }
    
    return undefined;
  }

  static evaluateStrategy(
    conflict: ConflictFile,
    strategy: AutoResolveStrategy
  ): { canResolve: boolean; resolution?: 'source' | 'target'; reason?: string } {
    switch (strategy) {
      case 'source':
        return {
          canResolve: true,
          resolution: 'source',
          reason: '源版本优先策略'
        };

      case 'target':
        return {
          canResolve: true,
          resolution: 'target',
          reason: '目标版本优先策略'
        };

      case 'latest': {
        const sourceMtime = conflict.sourceVersion.mtime;
        const targetMtime = conflict.targetVersion.mtime;
        
        if (sourceMtime === targetMtime) {
          return {
            canResolve: false,
            reason: '修改时间相同，无法自动决定'
          };
        }
        
        return {
          canResolve: true,
          resolution: sourceMtime > targetMtime ? 'source' : 'target',
          reason: sourceMtime > targetMtime 
            ? `源版本更新 (${new Date(sourceMtime).toISOString()} > ${new Date(targetMtime).toISOString()})`
            : `目标版本更新 (${new Date(targetMtime).toISOString()} > ${new Date(sourceMtime).toISOString()})`
        };
      }

      case 'larger': {
        const sourceSize = conflict.sourceVersion.size;
        const targetSize = conflict.targetVersion.size;
        
        if (sourceSize === targetSize) {
          return {
            canResolve: false,
            reason: '文件大小相同，无法自动决定'
          };
        }
        
        return {
          canResolve: true,
          resolution: sourceSize > targetSize ? 'source' : 'target',
          reason: sourceSize > targetSize 
            ? `源版本更大 (${sourceSize} bytes > ${targetSize} bytes)`
            : `目标版本更大 (${targetSize} bytes > ${sourceSize} bytes)`
        };
      }

      case 'manual':
      default:
        return {
          canResolve: false,
          reason: '手动解决策略，需要人工介入'
        };
    }
  }

  static tryAutoResolve(
    conflict: ConflictFile,
    config: SyncConfig
  ): AutoResolveResult {
    const rule = this.findMatchingRule(conflict.filePath, config.conflictAutoResolveRules);
    
    if (!rule) {
      return {
        canResolve: false,
        reason: '未找到匹配的自动解决规则'
      };
    }

    const result = this.evaluateStrategy(conflict, rule.strategy);

    return {
      canResolve: result.canResolve,
      resolution: result.resolution,
      strategy: rule.strategy,
      matchedRule: rule,
      reason: result.reason
    };
  }

  static async processConflicts(
    conflicts: ConflictFile[],
    config: SyncConfig,
    resolveCallback: (conflict: ConflictFile, resolution: 'source' | 'target', reason: string) => Promise<void>
  ): Promise<{
    autoResolved: ConflictFile[];
    needsManual: ConflictFile[];
  }> {
    const autoResolved: ConflictFile[] = [];
    const needsManual: ConflictFile[] = [];

    for (const conflict of conflicts) {
      const result = this.tryAutoResolve(conflict, config);
      
      if (result.canResolve && result.resolution) {
        try {
          await resolveCallback(conflict, result.resolution, result.reason || '自动解决');
          autoResolved.push(conflict);
          console.log(`[ConflictAutoResolver] Auto-resolved ${conflict.filePath}: ${result.resolution} (${result.reason})`);
        } catch (error) {
          console.error(`[ConflictAutoResolver] Failed to auto-resolve ${conflict.filePath}:`, error);
          needsManual.push(conflict);
        }
      } else {
        needsManual.push(conflict);
        console.log(`[ConflictAutoResolver] Manual resolution needed for ${conflict.filePath}: ${result.reason}`);
      }
    }

    return { autoResolved, needsManual };
  }

  static getStrategyDescription(strategy: AutoResolveStrategy): string {
    const descriptions: Record<AutoResolveStrategy, string> = {
      source: '源版本优先 - 始终采用源目录版本，适用于代码文件（开发机是权威来源）',
      target: '目标版本优先 - 始终采用目标目录版本，适用于发布文档（服务器是最终发布版）',
      latest: '时间戳优先 - 基于修改时间自动采用较新版本，适用于配置文件和文档',
      larger: '大小优先 - 采用较大文件，适用于日志文件（更新的日志通常更大）',
      manual: '手动解决 - 需要人工介入处理'
    };
    return descriptions[strategy] || strategy;
  }

  static getDefaultRules(): ConflictAutoResolveRule[] {
    return [
      { extension: '.js', strategy: 'source', description: '代码文件：开发机是权威来源' },
      { extension: '.ts', strategy: 'source', description: '代码文件：开发机是权威来源' },
      { extension: '.tsx', strategy: 'source', description: '代码文件：开发机是权威来源' },
      { extension: '.jsx', strategy: 'source', description: '代码文件：开发机是权威来源' },
      { extension: '.md', strategy: 'latest', description: '文档文件：基于修改时间自动采用较新版本' },
      { extension: '.txt', strategy: 'latest', description: '文档文件：基于修改时间自动采用较新版本' },
      { extension: '.log', strategy: 'larger', description: '日志文件：采用较大文件因为更新的日志通常更大' },
      { extension: '.json', strategy: 'latest', description: '配置文件：基于修改时间自动采用较新版本' },
      { extension: '.yml', strategy: 'latest', description: '配置文件：基于修改时间自动采用较新版本' },
      { extension: '.yaml', strategy: 'latest', description: '配置文件：基于修改时间自动采用较新版本' },
      { extension: '.xml', strategy: 'latest', description: '配置文件：基于修改时间自动采用较新版本' },
      { extension: '.css', strategy: 'source', description: '样式文件：开发机是权威来源' },
      { extension: '.scss', strategy: 'source', description: '样式文件：开发机是权威来源' },
      { extension: '.html', strategy: 'source', description: '模板文件：开发机是权威来源' }
    ];
  }
}
