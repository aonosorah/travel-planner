import { EmptyState, Heading, Screen } from '../components/ui';

export default function Memories() {
  return <Screen>
    <Heading title="Memories" subtitle="Keep the places, people and little moments that made the trip yours." />
    <EmptyState title="Your travel albums" description="Shared albums and photo uploads will be available once account permissions and private photo storage are connected." />
  </Screen>;
}
