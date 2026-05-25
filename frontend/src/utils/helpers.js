export function formatTime(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now - date;
  
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  if (days < 7) return `${days}天前`;
  
  return date.toLocaleDateString('zh-CN');
}

export function getStatusText(status) {
  const map = {
    open: '等待认领',
    matched: '进行中',
    completed: '待评价',
    closed: '已完成',
  };
  return map[status] || status;
}

export function getInitials(name) {
  return name ? name.charAt(0).toUpperCase() : '?';
}

export function generateId() {
  return Math.random().toString(36).substring(2, 9);
}
