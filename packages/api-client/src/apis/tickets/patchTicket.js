import axiosInstance from '../../axios/axiosInstance';

// body: 요청자 { title?, description? (OPEN일 때만), status?: 'CANCELED' }
//       임대인 { status?('IN_PROGRESS'|'DONE'|'CANCELED'), resolutionNote?, cost?,
//         DONE일 때 completedOn?('YYYY-MM-DD'), logTitle?(고쳤을 때만), completionDocumentIds?(uuid[]) }
export const patchTicket = async (ticketId, body) => {
  const { data } = await axiosInstance.patch(`/tickets/${ticketId}`, body);
  return data.data;
};
