import { createContext, useContext, useEffect, useState, type ReactNode, useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getWorkspaceMembers } from "@/server/workspaces.functions";

const PUBLIC_WORKSPACE_ID = "00000000-0000-0000-0000-000000000002";

const PUBLIC_WORKSPACE: Workspace = {
  id: PUBLIC_WORKSPACE_ID,
  name: "Public Workspace",
  slug: "public",
  logo_url: null,
  owner_id: "00000000-0000-0000-0000-000000000001",
  member_cap: 999999,
  is_current: true,
};

interface Workspace {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  owner_id: string;
  member_cap: number;
  is_current?: boolean;
}

interface Member {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  email: string | null;
  role: string;
}

interface WorkspaceContextValue {
  workspace: Workspace | null;
  workspaces: Workspace[];
  members: Member[];
  loading: boolean;
  refresh: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const getMembers = useServerFn(getWorkspaceMembers);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const m = await getMembers({ data: { workspaceId: PUBLIC_WORKSPACE_ID } });
      setMembers(m.members as Member[]);
    } catch {
      // ignore — members are optional
    }
  }, [getMembers]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <WorkspaceContext.Provider value={{ workspace: PUBLIC_WORKSPACE, workspaces: [PUBLIC_WORKSPACE], members, loading, refresh }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}