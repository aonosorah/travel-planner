import { EmptyState, Heading, Screen } from '../components/ui';

export default function Friends() {
  return <Screen>
    <Heading title="Friends" subtitle="Find your travel people." />
    <EmptyState title="Friends are coming next" description="Account creation, friend search, requests and trip invitations require the shared database. This preview does not publish your trips." />
  </Screen>;
}
