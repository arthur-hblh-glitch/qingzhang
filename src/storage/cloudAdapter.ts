import type { CloudSyncConfig, LedgerSnapshot } from '../types/ledger';
import type { CloudSyncAdapter } from './adapter';

/**
 * Placeholder adapter for optional future cloud sync (e.g. Supabase or a custom REST endpoint).
 * The app stays 100% local-first until the user connects a backend.
 */
export class PlaceholderCloudSyncAdapter implements CloudSyncAdapter {
  readonly provider: string;
  private readonly config: CloudSyncConfig;

  constructor(config: CloudSyncConfig) {
    this.config = config;
    this.provider = config.provider;
  }

  isConfigured(): boolean {
    return this.config.enabled && this.config.provider !== 'none' && Boolean(this.config.endpoint);
  }

  async pushSnapshot(_snapshot: LedgerSnapshot): Promise<{ syncedAt: number }> {
    throw new Error('尚未接入云端同步后端。请先使用本地 JSON 备份，或后续配置 Supabase/自定义接口。');
  }

  async pullSnapshot(): Promise<LedgerSnapshot | null> {
    throw new Error('尚未接入云端同步后端。');
  }
}
