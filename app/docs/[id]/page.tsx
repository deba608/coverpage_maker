import { DocumentEditor } from '@/components/DocumentEditor'

export const metadata = { title: 'Edit document - Coverpage Maker' }

export default async function DocumentPage({ params }: PageProps<'/docs/[id]'>) {
  const { id } = await params
  return <DocumentEditor key={id} id={id} />
}
