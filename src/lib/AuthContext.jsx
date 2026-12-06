import React, { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "@/api/client";

// Keeps track of who is signed in (via Supabase) for the whole app.
const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  // True after someone opens a "reset your password" email link
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setIsLoadingAuth(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
      if (event === "PASSWORD_RECOVERY") setIsPasswordRecovery(true);
      setIsLoadingAuth(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  const user = session?.user
    ? { id: session.user.id, email: session.user.email }
    : null;

  const logout = async () => {
    await supabase.auth.signOut();
    window.location.href = "/";
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!session,
        isLoadingAuth,
        isPasswordRecovery,
        finishPasswordRecovery: () => setIsPasswordRecovery(false),
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};
