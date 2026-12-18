"use client";

import { ShieldAlert } from "lucide-react";

// Same sign-out the portals use (see MobileRoleNavigation): clear the stored login, then go to the role picker.
function signOut() {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("authUser");
    localStorage.removeItem("userRole");
    window.location.href = "/";
}

export default function UnauthorizedPage() {
    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 text-center px-4">
            <ShieldAlert size={64} className="text-red-500 mb-4" />
            <h1 className="text-3xl font-bold text-gray-800 mb-2">Access Denied</h1>
            <p className="text-gray-600 mb-6">You do not have permission to view this page.</p>
            <button
                type="button"
                onClick={signOut}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
            >
                Sign Out & Switch Account
            </button>
        </div>
    );
}
