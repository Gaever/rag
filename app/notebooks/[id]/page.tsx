import NotebookView from "@/app/ui/NotebookView";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <NotebookView id={(await params).id} />; }
