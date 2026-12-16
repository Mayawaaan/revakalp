import React from "react";
import { Outlet } from "react-router-dom";
import useStore from "../../store/store";
import { isAuthorizedAdminUser } from "../../config/adminRoute";
import NotFound from "../../pages/NotFound";

const AdminProtectedRoute = () => {
  const user = useStore((state) => state.user);
  const authReady = useStore((state) => state.authReady);

  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-[#F7F1E5] text-[#38131E] text-sm tracking-[0.2em] uppercase">
        Loading…
      </div>
    );
  }

  if (!isAuthorizedAdminUser(user)) {
    return <NotFound />;
  }

  return <Outlet />;
};

export default AdminProtectedRoute;
