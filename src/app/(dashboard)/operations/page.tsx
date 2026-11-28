import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import OperationsClient from "@/components/modules/operations-client";
export default async function OperationsPage() {
  return <OperationsClient/>;
}
