// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 14/12/2026
// │ A popup the person must read and close, for errors that stop what they were doing
// └──────────────────────────────────────────────────────────────────────────┘

import Swal from 'sweetalert2';

// same arguments as toast.error(title, message), so a toast can be swapped for a popup
export function showError(title: string, message?: string) {
  return Swal.fire({
    icon: 'error',
    title,
    text: message,
    confirmButtonText: 'OK',
    confirmButtonColor: '#465fff',
    theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  });
}
