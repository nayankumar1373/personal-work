import { chatScreen } from './_chat.js';
export default (ctx) => chatScreen({ ctx, mode: 'pdf', endpoint: '/api/chat/pdf', docType: 'pdf', bodyKey: 'question', title: 'Chat with PDF', sub: 'Ask questions and get answers from your own document.', placeholder: 'Ask a question about the document...', suggestions: ['What is this document about?', 'Summarize the main points', 'List the key terms'] });
