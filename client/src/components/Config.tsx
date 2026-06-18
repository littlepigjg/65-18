import { useState, useEffect } from 'react';
import { configApi } from '../api';
import { SyncConfig, AutoResolveStrategy, ConflictAutoResolveRule } from '../types';

const STRATEGY_OPTIONS: { value: AutoResolveStrategy; label: string; description: string }[] = [
  { value: 'source', label: '源版本优先', description: '始终采用源目录版本，适用于代码文件' },
  { value: 'target', label: '目标版本优先', description: '始终采用目标目录版本，适用于发布文档' },
  { value: 'latest', label: '时间戳优先', description: '基于修改时间自动采用较新版本' },
  { value: 'larger', label: '大小优先', description: '采用较大文件，适用于日志文件' },
  { value: 'manual', label: '手动解决', description: '需要人工介入处理' }
];

export default function Config() {
  const [config, setConfig] = useState<SyncConfig | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newPattern, setNewPattern] = useState('');
  const [newRuleExt, setNewRuleExt] = useState('');
  const [newRuleStrategy, setNewRuleStrategy] = useState<AutoResolveStrategy>('source');

  useEffect(() => {
    loadConfig();
  }, []);

  async function loadConfig() {
    const data = await configApi.get();
    setConfig(data);
  }

  async function handleSave() {
    if (!config) return;
    
    setSaving(true);
    try {
      await configApi.update(config);
      setEditing(false);
      alert('配置已保存，同步服务已重启');
    } catch (error: any) {
      alert('保存失败: ' + error.message);
    } finally {
      setSaving(false);
    }
  }

  function handleChange(field: keyof SyncConfig, value: any) {
    if (!config) return;
    setConfig({ ...config, [field]: value });
  }

  function handleAddPattern() {
    if (!config || !newPattern.trim()) return;
    if (config.ignoredPatterns.includes(newPattern.trim())) {
      alert('该模式已存在');
      return;
    }
    setConfig({
      ...config,
      ignoredPatterns: [...config.ignoredPatterns, newPattern.trim()]
    });
    setNewPattern('');
  }

  function handleRemovePattern(pattern: string) {
    if (!config) return;
    setConfig({
      ...config,
      ignoredPatterns: config.ignoredPatterns.filter(p => p !== pattern)
    });
  }

  function handleAddRule() {
    if (!config || !newRuleExt.trim()) return;
    
    let ext = newRuleExt.trim().toLowerCase();
    if (!ext.startsWith('.')) {
      ext = '.' + ext;
    }
    
    if (config.conflictAutoResolveRules.some(r => r.extension.toLowerCase() === ext)) {
      alert('该扩展名的规则已存在');
      return;
    }
    
    const selectedOption = STRATEGY_OPTIONS.find(s => s.value === newRuleStrategy);
    
    setConfig({
      ...config,
      conflictAutoResolveRules: [
        ...config.conflictAutoResolveRules,
        {
          extension: ext,
          strategy: newRuleStrategy,
          description: selectedOption?.description
        }
      ]
    });
    setNewRuleExt('');
    setNewRuleStrategy('source');
  }

  function handleRemoveRule(extension: string) {
    if (!config) return;
    setConfig({
      ...config,
      conflictAutoResolveRules: config.conflictAutoResolveRules.filter(r => r.extension !== extension)
    });
  }

  function handleUpdateRuleStrategy(extension: string, strategy: AutoResolveStrategy) {
    if (!config) return;
    const selectedOption = STRATEGY_OPTIONS.find(s => s.value === strategy);
    setConfig({
      ...config,
      conflictAutoResolveRules: config.conflictAutoResolveRules.map(r =>
        r.extension === extension
          ? { ...r, strategy, description: selectedOption?.description }
          : r
      )
    });
  }

  function getStrategyLabel(strategy: AutoResolveStrategy): string {
    return STRATEGY_OPTIONS.find(s => s.value === strategy)?.label || strategy;
  }

  if (!config) {
    return (
      <div className="loading">
        <div className="spinner"></div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <h2>⚙️ 同步配置</h2>
        <div style={{ display: 'flex', gap: '8px' }}>
          {editing ? (
            <>
              <button
                className="btn btn-secondary"
                onClick={() => { loadConfig(); setEditing(false); }}
                disabled={saving}
              >
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? '保存中...' : '💾 保存配置'}
              </button>
            </>
          ) : (
            <button className="btn btn-primary" onClick={() => setEditing(true)}>
              ✏️ 编辑配置
            </button>
          )}
        </div>
      </div>

      <div className="form-row">
        <div className="form-group">
          <label>源目录路径</label>
          <input
            type="text"
            value={config.sourceDir}
            onChange={(e) => handleChange('sourceDir', e.target.value)}
            disabled={!editing}
          />
        </div>
        <div className="form-group">
          <label>目标目录路径</label>
          <input
            type="text"
            value={config.targetDir}
            onChange={(e) => handleChange('targetDir', e.target.value)}
            disabled={!editing}
          />
        </div>
      </div>

      <div className="form-row">
        <div className="form-group">
          <label>同步间隔 (毫秒)</label>
          <input
            type="number"
            value={config.syncInterval}
            onChange={(e) => handleChange('syncInterval', parseInt(e.target.value) || 5000)}
            disabled={!editing}
            min="1000"
          />
        </div>
        <div className="form-group">
          <label>冲突解决策略</label>
          <select
            value={config.conflictStrategy}
            onChange={(e) => handleChange('conflictStrategy', e.target.value)}
            disabled={!editing}
          >
            <option value="manual">手动解决（推荐）</option>
            <option value="latest">保留最新版本</option>
            <option value="source">始终保留源目录版本</option>
            <option value="target">始终保留目标目录版本</option>
          </select>
        </div>
      </div>

      <div className="form-group">
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            type="checkbox"
            checked={config.autoResolve}
            onChange={(e) => handleChange('autoResolve', e.target.checked)}
            disabled={!editing}
          />
          自动解决冲突（不推荐，可能导致数据丢失）
        </label>
      </div>

      <div className="form-group">
        <label>忽略的文件/目录模式</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          {config.ignoredPatterns.map((pattern) => (
            <span
              key={pattern}
              className="badge badge-info"
              style={{ padding: '8px 12px', fontSize: '13px' }}
            >
              {pattern}
              {editing && (
                <span
                  onClick={() => handleRemovePattern(pattern)}
                  style={{
                    marginLeft: '8px',
                    cursor: 'pointer',
                    fontWeight: 'bold'
                  }}
                >
                  ×
                </span>
              )}
            </span>
          ))}
        </div>
        {editing && (
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              value={newPattern}
              onChange={(e) => setNewPattern(e.target.value)}
              placeholder="添加忽略模式，如 node_modules 或 *.tmp"
              onKeyPress={(e) => e.key === 'Enter' && handleAddPattern()}
            />
            <button className="btn btn-secondary" onClick={handleAddPattern}>
              添加
            </button>
          </div>
        )}
      </div>

      <div className="form-group">
        <label>📋 自动冲突解决规则（按文件扩展名）</label>
        <div style={{ marginTop: '12px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#edf2f7' }}>
                <th style={{ padding: '10px', textAlign: 'left', borderBottom: '2px solid #cbd5e0' }}>文件扩展名</th>
                <th style={{ padding: '10px', textAlign: 'left', borderBottom: '2px solid #cbd5e0' }}>解决策略</th>
                <th style={{ padding: '10px', textAlign: 'left', borderBottom: '2px solid #cbd5e0' }}>说明</th>
                {editing && (
                  <th style={{ padding: '10px', textAlign: 'center', borderBottom: '2px solid #cbd5e0', width: '80px' }}>操作</th>
                )}
              </tr>
            </thead>
            <tbody>
              {config.conflictAutoResolveRules.map((rule) => (
                <tr key={rule.extension} style={{ borderBottom: '1px solid #e2e8f0' }}>
                  <td style={{ padding: '10px', fontFamily: 'monospace', fontWeight: '600' }}>
                    {rule.extension}
                  </td>
                  <td style={{ padding: '10px' }}>
                    {editing ? (
                      <select
                        value={rule.strategy}
                        onChange={(e) => handleUpdateRuleStrategy(rule.extension, e.target.value as AutoResolveStrategy)}
                        style={{ width: '100%', padding: '6px', borderRadius: '4px', border: '1px solid #cbd5e0' }}
                      >
                        {STRATEGY_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    ) : (
                      <span className={`badge ${
                        rule.strategy === 'source' ? 'badge-primary' :
                        rule.strategy === 'target' ? 'badge-info' :
                        rule.strategy === 'latest' ? 'badge-success' :
                        rule.strategy === 'larger' ? 'badge-warning' :
                        'badge-danger'
                      }`}>
                        {getStrategyLabel(rule.strategy)}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '10px', fontSize: '13px', color: '#718096' }}>
                    {rule.description || '-'}
                  </td>
                  {editing && (
                    <td style={{ padding: '10px', textAlign: 'center' }}>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => handleRemoveRule(rule.extension)}
                        style={{ padding: '4px 8px', fontSize: '12px' }}
                      >
                        删除
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {editing && (
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <input
              type="text"
              value={newRuleExt}
              onChange={(e) => setNewRuleExt(e.target.value)}
              placeholder="文件扩展名，如 .js 或 .md"
              style={{ flex: 1, padding: '8px', borderRadius: '4px', border: '1px solid #cbd5e0' }}
              onKeyPress={(e) => e.key === 'Enter' && handleAddRule()}
            />
            <select
              value={newRuleStrategy}
              onChange={(e) => setNewRuleStrategy(e.target.value as AutoResolveStrategy)}
              style={{ padding: '8px', borderRadius: '4px', border: '1px solid #cbd5e0', minWidth: '140px' }}
            >
              {STRATEGY_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <button className="btn btn-primary" onClick={handleAddRule}>
              添加规则
            </button>
          </div>
        )}
      </div>

      <div style={{ padding: '16px', background: '#f7fafc', borderRadius: '8px', marginTop: '16px' }}>
        <h4 style={{ marginBottom: '8px', color: '#4a5568' }}>💡 配置说明</h4>
        <ul style={{ fontSize: '13px', color: '#718096', paddingLeft: '20px' }}>
          <li><strong>同步间隔</strong>: 检测到文件变化后等待多久开始同步，默认 5000ms (5秒)</li>
          <li><strong>忽略模式</strong>: 支持目录名（如 node_modules）和通配符（如 *.log）</li>
          <li><strong>冲突策略</strong>: 建议使用"手动解决"以避免意外数据丢失</li>
          <li><strong>自动解决</strong>: 仅在完全信任自动策略时启用，可能覆盖重要修改</li>
          <li><strong>源版本优先</strong>: 代码文件（.js, .ts 等）- 开发机是权威来源</li>
          <li><strong>目标版本优先</strong>: 发布文档 - 服务器是最终发布版</li>
          <li><strong>时间戳优先</strong>: 配置文件、文档（.json, .md 等）- 采用较新版本</li>
          <li><strong>大小优先</strong>: 日志文件（.log）- 更新的日志通常更大</li>
          <li><strong>手动解决</strong>: 无匹配规则或无法自动决定时，需要人工介入</li>
        </ul>
      </div>
    </div>
  );
}
