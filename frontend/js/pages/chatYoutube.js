import { chatScreen } from './_chat.js';
export default (ctx) => chatScreen({ ctx, mode: 'youtube', endpoint: '/api/chat/youtube', docType: 'youtube', bodyKey: 'question', title: 'Chat with YouTube', sub: 'Ask questions about a lecture video using its transcript.', placeholder: 'Ask a question about the video...', suggestions: ['What is the video about?', 'Summarize the key ideas'] });
