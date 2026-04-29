import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useServerFn } from "@tanstack/react-start";
import { acceptInvite, previewInvite } from "@/server/workspaces.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Users } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/invite/$token")({
  head: () => ({
    meta: [{ title: "Join workspace — Cohort" }],
  }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  const { session, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const previewFn = useServerFn(previewInvite);
  const acceptFn = useServerFn(acceptInvite);
  const [state, setState] = useState<
    | { kind: "loading" }
    | { kind: "invalid"; reason: string }
    | { kind: "valid"; workspaceName: string }
  >({ kind: "loading" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    previewFn({ data: { token } })
      .then((res) => {
        if (!res.valid) {
          setState({ kind: "invalid", reason: res.reason ?? "invalid" });
        } else {
          setState({ kind: "valid", workspaceName: res.workspace?.name ?? "Workspace" });
        }
      })
      .catch(() => setState({ kind: "invalid", reason: "error" }));
  }, [token, previewFn]);

  const handleAccept = async () => {
    if (!session) {
      // Stash invite token for after login
      sessionStorage.setItem("pending_invite", token);
      navigate({ to: "/auth" });
      return;
    }
    setBusy(true);
    try {
      await acceptFn({ data: { token } });
      toast.success(`Joined ${state.kind === "valid" ? state.workspaceName : "workspace"}`);
      navigate({ to: "/" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not join");
    } finally {
      setBusy(false);
    }
  };

  if (authLoading || state.kind === "loading") {
    return (
      <div className="min-h-screen grid place-items-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-screen grid place-items-center bg-background p-6">
      <Card className="w-full max-w-md border-border/50">
        <CardHeader>
          <div className="h-10 w-10 rounded-md bg-primary/10 grid place-items-center mb-2">
            <Users className="h-5 w-5 text-primary" />
          </div>
          {state.kind === "valid" ? (
            <>
              <CardTitle className="text-2xl">Join {state.workspaceName}</CardTitle>
              <CardDescription>You've been invited to collaborate.</CardDescription>
            </>
          ) : (
            <>
              <CardTitle className="text-2xl">Invite unavailable</CardTitle>
              <CardDescription>
                {state.reason === "expired" && "This invite has expired."}
                {state.reason === "revoked" && "This invite has been revoked."}
                {state.reason === "exhausted" && "This invite has reached its usage limit."}
                {state.reason === "not_found" && "We couldn't find this invite."}
                {state.reason === "error" && "Something went wrong checking the invite."}
              </CardDescription>
            </>
          )}
        </CardHeader>
        <CardContent>
          {state.kind === "valid" ? (
            <Button onClick={handleAccept} className="w-full" disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {session ? "Accept invite" : "Sign in to join"}
            </Button>
          ) : (
            <Button variant="outline" onClick={() => navigate({ to: "/" })} className="w-full">
              Go home
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
