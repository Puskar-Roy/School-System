"use client";

import { Provider } from 'react-redux';
import { store } from '@/redux';
import { useEffect } from 'react';
import { hydrateAuth } from '@/redux/slices/authSlice';
import { Toaster } from 'react-hot-toast';

function HydrateAuth() {
  useEffect(() => {
    store.dispatch(hydrateAuth());
  }, []);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <HydrateAuth />
      <Toaster
        position="top-right"
        reverseOrder={false}
        gutter={8}
        // Inset on both sides so a toast never runs off a phone screen.
        containerStyle={{
          position: 'fixed',
          top: 16,
          left: 16,
          right: 16,
          zIndex: 99999,
        }}
        // Light card with a coloured edge: readable on every page, including the dark sidebar.
        toastOptions={{
          duration: 4000,
          style: {
            background: '#ffffff',
            color: '#1f2937',
            padding: '12px 14px',
            borderRadius: '10px',
            border: '1px solid #e5e7eb',
            borderLeft: '4px solid #2563eb',
            boxShadow: '0 10px 25px rgba(15, 23, 42, 0.15)',
            fontSize: '14px',
            lineHeight: '1.4',
            fontWeight: '500',
            maxWidth: 'min(420px, calc(100vw - 32px))',
            overflowWrap: 'anywhere',
          },
          success: {
            duration: 4000,
            style: { borderLeft: '4px solid #059669' },
            iconTheme: { primary: '#059669', secondary: '#ffffff' },
          },
          error: {
            duration: 5000,
            style: { borderLeft: '4px solid #dc2626' },
            iconTheme: { primary: '#dc2626', secondary: '#ffffff' },
          },
        }}
      />
      {children}
    </Provider>
  );
}