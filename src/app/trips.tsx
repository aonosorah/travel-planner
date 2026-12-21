import { useState } from 'react';
import { useAuth } from '../components/auth';
import CloudTrips from '../components/cloud-trips';
import LocalTrips from '../components/local-trips';
import { EmptyState, Heading, Screen } from '../components/ui';

export default function Trips() {
  const { session, loading } = useAuth();
  const [showLocal, setShowLocal] = useState(false);
  if (loading) return <Screen><Heading title="Trips" subtitle="Your next adventure." /><EmptyState title="Loading your account" description="Please wait a moment." /></Screen>;
  if (!session) return <LocalTrips key="guest" />;
  if (showLocal) return <LocalTrips key="local" onBack={() => setShowLocal(false)} />;
  return <CloudTrips key={session.user.id} userId={session.user.id} onLocal={() => setShowLocal(true)} />;
}
