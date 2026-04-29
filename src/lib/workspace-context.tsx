import { createContext, useContext, useEffect, useState, type ReactNode, useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getMyWorkspaces, getWorkspaceMembers } from "@/server/workspaces.functions";
import { useAuth } from "./auth-context";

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
  const { session } = useAuth();
  const getMine = useServerFn(getMyWorkspaces);
  const getMembers = useServerFn(getWorkspaceMembers);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const r = await getMine();
      setWorkspaces(r.workspaces as Workspace[]);
      setWorkspace(r.current as Workspace | null);
      if (r.current) {
        const m = await getMembers({ data: { workspaceId: r.current.id } });
        setMembers(m.members as Member[]);
      }
    } finally {
      setLoading(false);
    }
  }, [session, getMine, getMembers]);

  useEffect(() => {
    if (session) refresh();
  }, [session, refresh]);

  return (
    <WorkspaceContext.Provider value={{ workspace, workspaces, members, loading, refresh }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}