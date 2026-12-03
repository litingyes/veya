interface VeyaShell {
  openTarget(url: string): Promise<{ ok: boolean; error?: string }>;
  cli(): Promise<{
    path: string;
    onPath: boolean;
    profile?: string;
  } | null>;
}

interface Window {
  veyaShell?: VeyaShell;
}
