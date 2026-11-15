import { fetchWrapper } from "../../utils/api";

// The consent page's data: who is asking and for what, or where to go next
// (the provider asks for the sign-in step first, which the session answers).
// Any failure but a 401 (the sign-in dialog handles that) means the request
// is no longer valid.
export async function loader({ params }) {
  try {
    return await fetchWrapper({ url: `oauth/interaction/${params.uid}` });
  } catch (error) {
    if (error.status === 401) throw error;
    return { expired: true };
  }
}

export { default } from "./Connect";
