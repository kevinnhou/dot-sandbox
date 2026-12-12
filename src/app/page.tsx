import { HomeView } from "@/components/home";
import { homeOf } from "@/lib/site/home";
import { site } from "@/lib/site/source";

export default async function Home() {
  return <HomeView home={await homeOf(site())} />;
}
