import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUser, uid, type Role } from "@/lib/store";
import { Eye, EyeOff, Sparkles } from "lucide-react";
import { toast } from "sonner";

export function AuthModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [, setUser] = useUser();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [role, setRole] = useState<Role>("customer");
  const [showPw, setShowPw] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !pw || (mode === "signup" && !name)) {
      toast.error("Please fill in all fields");
      return;
    }
    setUser({
      id: uid(),
      name: mode === "signup" ? name : email.split("@")[0],
      email,
      role,
    });
    toast.success(mode === "signup" ? "Welcome to ProService 🎉" : "Welcome back!");
    onOpenChange(false);
    setName(""); setEmail(""); setPw("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-3xl p-0 overflow-hidden border-border">
        <div className="bg-gradient-primary text-primary-foreground p-6 text-center">
          <div className="mx-auto w-12 h-12 grid place-items-center bg-white/15 rounded-2xl mb-3">
            <Sparkles className="w-5 h-5" />
          </div>
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold text-white">
              {mode === "login" ? "Welcome back" : "Join ProService"}
            </DialogTitle>
            <DialogDescription className="text-white/80">
              {mode === "login" ? "Sign in to continue" : "Create your account in seconds"}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-2 gap-2 p-1 bg-secondary rounded-xl mb-5">
            {(["customer", "professional"] as Role[]).map((r) => (
              <button
                key={r}
                onClick={() => setRole(r)}
                className={`py-2 rounded-lg text-sm font-medium capitalize transition ${
                  role === r ? "bg-background shadow-soft" : "text-muted-foreground"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-3">
            {mode === "signup" && (
              <div>
                <Label className="text-xs">Full name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Jane Doe"
                  className="rounded-xl h-11 mt-1"
                />
              </div>
            )}
            <div>
              <Label className="text-xs">Email</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                className="rounded-xl h-11 mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">Password</Label>
              <div className="relative mt-1">
                <Input
                  type={showPw ? "text" : "password"}
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  placeholder="••••••••"
                  className="rounded-xl h-11 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-11 rounded-xl bg-gradient-primary text-primary-foreground hover:opacity-95 shadow-soft"
            >
              {mode === "login" ? "Sign in" : "Create account"}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-4">
            {mode === "login" ? "New here?" : "Already have an account?"}{" "}
            <button
              className="text-primary font-medium"
              onClick={() => setMode(mode === "login" ? "signup" : "login")}
            >
              {mode === "login" ? "Create account" : "Sign in"}
            </button>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
