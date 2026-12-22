import { useLocale } from "../components/locale";
import { useState } from 'react';
import { useAuth } from '../components/auth';
import CloudTrips from '../components/cloud-trips';
import LocalTrips from '../components/local-trips';
import { EmptyState, Heading, Screen } from '../components/ui';

export default function Trips() {
  const {t:tr}=useLocale();
  const { session, loading } = useAuth();
  const [showLocal, setShowLocal] = useState(false);
  if (loading) return <Screen><Heading title={tr("Trips")} subtitle={tr("Your next adventure.")} /><EmptyState title={tr("Loading your account")} description={tr("Please wait a moment.")} /></Screen>;
  if (!session) return <LocalTrips key="guest" />;
  if (showLocal) return <LocalTrips key="local" onBack={() => setShowLocal(false)} />;
  return <CloudTrips key={session.user.id} userId={session.user.id} onLocal={() => setShowLocal(true)} />;
}
