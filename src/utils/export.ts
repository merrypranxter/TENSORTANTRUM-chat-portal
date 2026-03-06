import { jsPDF } from 'jspdf';
import { Message, Conversation } from '../types';

export const exportToTxt = (messages: Message[]) => {
  const content = messages
    .map(m => `[${new Date(m.timestamp).toLocaleString()}] ${m.role.toUpperCase()}: ${m.content}`)
    .join('\n\n');
  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tt_transcript_${Date.now()}.txt`;
  a.click();
};

export const exportToJson = (conversation: Conversation) => {
  const content = JSON.stringify(conversation, null, 2);
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tt_data_${conversation.id}.json`;
  a.click();
};

export const exportToPdf = (messages: Message[], title: string = "TENSOR TANTRUM TERMINAL PRINTOUT") => {
  const doc = new jsPDF();
  const margin = 20;
  let y = margin;

  // Background
  doc.setFillColor(5, 5, 5);
  doc.rect(0, 0, 210, 297, 'F');

  // Header
  doc.setTextColor(255, 0, 255); // Neon Pink
  doc.setFont('courier', 'bold');
  doc.setFontSize(18);
  doc.text(title, margin, y);
  y += 10;

  doc.setDrawColor(0, 255, 255); // Neon Cyan
  doc.line(margin, y, 190, y);
  y += 15;

  doc.setFontSize(10);
  doc.setTextColor(192, 192, 192); // Chrome Silver

  messages.forEach(m => {
    const roleText = `[${m.role.toUpperCase()}] > `;
    doc.setTextColor(m.role === 'user' ? 0 : 255, 255, 255); // White for user, cyan for assistant
    if (m.role === 'assistant') doc.setTextColor(0, 255, 255);
    
    const lines = doc.splitTextToSize(`${roleText}${m.content}`, 170);
    
    if (y + (lines.length * 5) > 280) {
      doc.addPage();
      doc.setFillColor(5, 5, 5);
      doc.rect(0, 0, 210, 297, 'F');
      y = margin;
    }

    doc.text(lines, margin, y);
    y += (lines.length * 5) + 10;
  });

  doc.save(`tt_printout_${Date.now()}.pdf`);
};
