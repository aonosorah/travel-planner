import { EmptyState, Heading, Screen } from '../components/ui';

export default function Profile() {
  return <Screen>
    <Heading title="Profile" subtitle="Your travel identity." />
    <EmptyState title="Local preview" description="No account is connected yet. Trip ideas are saved on this device only; they are not shared with friends." />
  </Screen>;
}
