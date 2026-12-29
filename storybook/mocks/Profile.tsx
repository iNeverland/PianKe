import Modal from '@/components/common/Modal'
export default function Profile({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="个人中心">
      演示账户 · 未连接云端
    </Modal>
  )
}
