
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Send, Users, Lock, AtSign, ChevronRight, X, MessageSquare, 
  Shield, Globe, Plane, Banknote, Clock, Bell, User, AlertTriangle, Database, Info,
  RefreshCw, Copy, Check, UserPlus, UserMinus, Plus, MessageCircle, MoreHorizontal
} from 'lucide-react';
import { PortalUser, UserRole, Notification, ChatGroup } from '../types';
import { 
  listMessages, sendMessage, subscribeToChat, ChatMessage,
  listPortalUsers, pushNotificationToUser, listMyGroups,
  createChatGroup, addMemberToGroup, removeMemberFromGroup 
} from '../services/storageService';

interface ChatSidebarProps {
  currentUser: PortalUser;
  onClose: () => void;
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({ currentUser, onClose }) => {
  const [activeChannel, setActiveChannel] = useState<string>('global');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [mentionSearch, setMentionSearch] = useState<string | null>(null);
  const [allUsers, setAllUsers] = useState<PortalUser[]>([]);
  const [myGroups, setMyGroups] = useState<ChatGroup[]>([]);
  const [dbError, setDbError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [copiedSql, setCopiedSql] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const FULL_SQL_SCHEMA = `-- Run in Supabase SQL Editor:
-- 1. Tables
CREATE TABLE IF NOT EXISTS messages (id uuid DEFAULT gen_random_uuid() PRIMARY KEY, created_at timestamptz DEFAULT now(), channel text NOT NULL, sender_email text NOT NULL, sender_role text NOT NULL, text text NOT NULL);
CREATE TABLE IF NOT EXISTS chat_groups (id uuid DEFAULT gen_random_uuid() PRIMARY KEY, created_at timestamptz DEFAULT now(), name text NOT NULL, creator_email text NOT NULL, is_dm boolean DEFAULT false);
CREATE TABLE IF NOT EXISTS chat_members (id uuid DEFAULT gen_random_uuid() PRIMARY KEY, group_id uuid REFERENCES chat_groups(id) ON DELETE CASCADE, user_email text NOT NULL, UNIQUE(group_id, user_email));

-- 2. Realtime config
ALTER TABLE messages REPLICA IDENTITY FULL;
ALTER TABLE chat_groups REPLICA IDENTITY FULL;
ALTER TABLE chat_members REPLICA IDENTITY FULL;
DROP PUBLICATION IF EXISTS chat_realtime;
CREATE PUBLICATION chat_realtime FOR TABLE messages, chat_groups, chat_members;`;

  const currentGroup = useMemo(() => {
    if (['global', 'ticketing', 'refunds', 'admin'].includes(activeChannel)) {
      return { id: activeChannel, name: activeChannel.toUpperCase(), is_dm: false, members: [] };
    }
    return myGroups.find(g => g.id === activeChannel);
  }, [activeChannel, myGroups]);

  const loadInitialData = async () => {
    setIsLoading(true);
    setDbError(null);
    try {
      const users = await listPortalUsers();
      setAllUsers(users);
      const groups = await listMyGroups(currentUser.email);
      setMyGroups(groups);
      
      // Attempt to load messages for the active channel to verify table existence
      const { error } = await listMessages(activeChannel);
      if (error) setDbError(error);
    } catch (e: any) {
      setDbError(e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const loadMessages = async () => {
    const { data, error } = await listMessages(activeChannel);
    if (error) setDbError(error);
    else {
      setMessages(data);
      setDbError(null);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    if (!dbError) {
      loadMessages();
      const unsubscribe = subscribeToChat(activeChannel, (newMsg) => {
        setMessages(prev => [...prev, newMsg]);
      });
      return () => { if(unsubscribe) unsubscribe(); };
    }
  }, [activeChannel, dbError === null]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleCopySql = () => {
    navigator.clipboard.writeText(FULL_SQL_SCHEMA);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
  };

  const startDM = async (targetUser: PortalUser) => {
    if (dbError) return;
    const existing = myGroups.find(g => g.is_dm && g.members?.includes(targetUser.email));
    if (existing) {
      setActiveChannel(existing.id);
    } else {
      const newGroup = await createChatGroup(`DM: ${targetUser.email}`, [currentUser.email, targetUser.email], true);
      if (newGroup) {
        setMyGroups(prev => [...prev, newGroup]);
        setActiveChannel(newGroup.id);
      }
    }
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim() || dbError) return;
    const newGroup = await createChatGroup(newGroupName, [currentUser.email]);
    if (newGroup) {
      setMyGroups(prev => [...prev, newGroup]);
      setActiveChannel(newGroup.id);
      setNewGroupName('');
      setShowCreateGroup(false);
    }
  };

  const handleRemoveMember = async (email: string) => {
    if (!currentGroup || currentGroup.id === 'global' || dbError) return;
    const success = await removeMemberFromGroup(currentGroup.id, email);
    if (success) {
      setMyGroups(prev => prev.map(g => g.id === currentGroup.id ? { ...g, members: g.members?.filter(m => m !== email) } : g));
      if (email === currentUser.email) setActiveChannel('global');
    }
  };

  const handleAddMember = async (email: string) => {
    if (!currentGroup || currentGroup.id === 'global' || dbError) return;
    const success = await addMemberToGroup(currentGroup.id, email);
    if (success) {
      setMyGroups(prev => prev.map(g => g.id === currentGroup.id ? { ...g, members: [...(g.members || []), email] } : g));
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || dbError) return;
    const text = inputText.trim();
    setInputText('');
    await sendMessage({ channel: activeChannel, sender_email: currentUser.email, sender_role: currentUser.role, text });
  };

  return (
    <div className="fixed inset-0 left-20 z-40 bg-slate-50 animate-fade-in overflow-hidden flex flex-col">
      <div className="h-20 bg-white border-b border-gray-200 px-8 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-5">
          <div className="p-2.5 bg-indigo-600 rounded-xl text-white shadow-lg shadow-indigo-100">
            <MessageSquare size={24} />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight">Communications Hub</h1>
            <div className="flex items-center gap-2">
              <span className="text-slate-400 text-[10px] font-black uppercase tracking-[0.2em]">Neural Network Active</span>
              {currentGroup && !['global', 'ticketing', 'refunds', 'admin'].includes(activeChannel) && (
                <button onClick={() => setShowMemberModal(true)} className="flex items-center gap-1.5 px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-full text-[9px] font-black uppercase tracking-tighter hover:bg-indigo-100 transition-all">
                  <Users size={10} /> {currentGroup.members?.length || 0} Members
                </button>
              )}
            </div>
          </div>
        </div>
        <button onClick={onClose} className="p-2.5 bg-slate-100 rounded-xl text-slate-400 hover:bg-slate-200 hover:text-slate-900 transition-all"><X size={24} /></button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Unified Sidebar */}
        <div className="w-80 bg-white border-r border-slate-100 p-6 space-y-8 shrink-0 overflow-y-auto custom-scrollbar">
           {/* Section 1: Standard Channels */}
           <div className="space-y-2">
             <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Team Corridors</span>
             <button onClick={() => setActiveChannel('global')} className={`w-full p-3.5 rounded-2xl flex items-center gap-4 transition-all ${activeChannel === 'global' ? 'bg-indigo-50 border-indigo-100 shadow-sm text-indigo-700' : 'hover:bg-slate-50 text-slate-600'}`}>
                <div className="p-2 rounded-xl bg-white shadow-sm"><Globe size={16}/></div>
                <span className="text-xs font-black uppercase">Global Floor</span>
             </button>
             {['ADMIN', 'TICKETING'].includes(currentUser.role) && (
               <button onClick={() => setActiveChannel('ticketing')} className={`w-full p-3.5 rounded-2xl flex items-center gap-4 transition-all ${activeChannel === 'ticketing' ? 'bg-blue-50 border-blue-100 shadow-sm text-blue-700' : 'hover:bg-slate-50 text-slate-600'}`}>
                  <div className="p-2 rounded-xl bg-white shadow-sm text-blue-600"><Plane size={16}/></div>
                  <span className="text-xs font-black uppercase">Ticketing Desk</span>
               </button>
             )}
             {['ADMIN', 'REFUNDS'].includes(currentUser.role) && (
               <button onClick={() => setActiveChannel('refunds')} className={`w-full p-3.5 rounded-2xl flex items-center gap-4 transition-all ${activeChannel === 'refunds' ? 'bg-emerald-50 border-emerald-100 shadow-sm text-emerald-700' : 'hover:bg-slate-50 text-slate-600'}`}>
                  <div className="p-2 rounded-xl bg-white shadow-sm text-emerald-600"><Banknote size={16}/></div>
                  <span className="text-xs font-black uppercase">Refunds Desk</span>
               </button>
             )}
           </div>

           {/* Section 2: Custom Groups */}
           <div className="space-y-2">
             <div className="flex items-center justify-between ml-1">
               <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Custom Groups</span>
               <button onClick={() => setShowCreateGroup(true)} className="p-1 hover:bg-slate-100 rounded-lg text-indigo-600 transition-all"><Plus size={14}/></button>
             </div>
             {myGroups.filter(g => !g.is_dm).map(g => (
                <button key={g.id} onClick={() => setActiveChannel(g.id)} className={`w-full p-3.5 rounded-2xl flex items-center gap-4 transition-all ${activeChannel === g.id ? 'bg-indigo-50 border-indigo-100 shadow-sm text-indigo-700' : 'hover:bg-slate-50 text-slate-600'}`}>
                  <div className="p-2 rounded-xl bg-white shadow-sm text-indigo-400"><Users size={16}/></div>
                  <span className="text-xs font-black uppercase truncate">{g.name}</span>
                </button>
             ))}
           </div>

           {/* Section 3: Direct Messages */}
           <div className="space-y-2">
             <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Direct Messages</span>
             {allUsers.filter(u => u.email !== currentUser.email).map(u => {
                const isActive = activeChannel === myGroups.find(g => g.is_dm && g.members?.includes(u.email))?.id;
                return (
                  <button key={u.id} onClick={() => startDM(u)} className={`w-full p-3.5 rounded-2xl flex items-center gap-4 transition-all ${isActive ? 'bg-indigo-50 border-indigo-100 shadow-sm text-indigo-700' : 'hover:bg-slate-50 text-slate-600'}`}>
                    <div className="relative">
                      <div className="p-2 rounded-xl bg-white shadow-sm text-slate-400"><User size={16}/></div>
                      <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white"></div>
                    </div>
                    <div className="text-left overflow-hidden">
                       <p className="text-xs font-black uppercase truncate">{u.email.split('@')[0]}</p>
                       <p className="text-[8px] font-bold text-slate-400 uppercase tracking-tighter">{u.role}</p>
                    </div>
                  </button>
                );
             })}
           </div>
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col bg-slate-50/50 relative">
          <div className="flex-1 overflow-y-auto p-10 space-y-8 custom-scrollbar">
            {isLoading ? (
               <div className="h-full flex flex-col items-center justify-center space-y-4">
                  <RefreshCw size={32} className="text-indigo-600 animate-spin" />
                  <p className="text-[10px] font-black uppercase text-slate-400">Loading Cloud Stream...</p>
               </div>
            ) : dbError ? (
               <div className="max-w-3xl mx-auto py-12 animate-fade-in space-y-8">
                  <div className="bg-white p-10 rounded-[3rem] shadow-2xl border-2 border-red-100 text-center">
                    <div className="w-20 h-20 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                      <AlertTriangle size={40} />
                    </div>
                    <h3 className="text-2xl font-black text-slate-900 mb-2 uppercase tracking-tight">Database Schema Missing</h3>
                    <p className="text-slate-500 font-medium mb-8">DMs and Groups require specific tables in your Supabase project. Use the corrected script below.</p>
                    
                    <div className="bg-slate-900 rounded-3xl p-6 text-left relative group">
                       <div className="flex items-center justify-between mb-4">
                          <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Required SQL Script (v2)</span>
                          <button 
                            onClick={handleCopySql}
                            className="flex items-center gap-2 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[10px] font-black uppercase transition-all"
                          >
                            {copiedSql ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                            {copiedSql ? 'Copied' : 'Copy Code'}
                          </button>
                       </div>
                       <pre className="text-[11px] font-mono text-emerald-400 overflow-x-auto custom-scrollbar leading-relaxed whitespace-pre-wrap">
{FULL_SQL_SCHEMA}
                       </pre>
                    </div>

                    <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
                       <div className="p-5 bg-indigo-50/50 rounded-2xl border border-indigo-100">
                          <h4 className="text-[10px] font-black text-indigo-700 uppercase mb-2">Instructions</h4>
                          <p className="text-[11px] font-bold text-slate-700">Paste the SQL into your Supabase Dashboard and run it to enable Group/DM support.</p>
                       </div>
                       <div className="p-5 bg-emerald-50/50 rounded-2xl border border-emerald-100">
                          <h4 className="text-[10px] font-black text-emerald-700 uppercase mb-2">Live Status</h4>
                          <p className="text-[11px] font-bold text-slate-700">This script fixes the 'IF NOT EXISTS' syntax error from previous versions.</p>
                       </div>
                    </div>

                    <button 
                      onClick={loadInitialData}
                      className="mt-10 w-full py-5 bg-indigo-600 text-white rounded-2xl font-black text-sm uppercase tracking-[0.2em] shadow-xl hover:bg-indigo-700 transition-all flex items-center justify-center gap-3"
                    >
                      <RefreshCw size={20} /> Verify Database Connection
                    </button>
                  </div>
               </div>
            ) : messages.map((msg) => (
              <div key={msg.id} className={`flex flex-col ${msg.sender_email === currentUser.email ? 'items-end' : 'items-start'} animate-fade-in`}>
                <div className="flex items-center gap-2 mb-2 px-1">
                   <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{msg.sender_email.split('@')[0]}</span>
                   <span className={`text-[8px] font-black uppercase tracking-tighter px-1.5 py-0.5 rounded border ${msg.sender_role === 'ADMIN' ? 'bg-red-50 text-red-600 border-red-100' : 'bg-indigo-50 text-indigo-700 border-indigo-100'}`}>{msg.sender_role}</span>
                </div>
                <div className={`p-4 rounded-2xl text-xs font-bold shadow-sm border max-w-[70%] ${msg.sender_email === currentUser.email ? 'bg-indigo-600 text-white border-indigo-700 rounded-tr-none' : 'bg-white text-slate-800 border-slate-200 rounded-tl-none'}`}>
                   {msg.text}
                </div>
                <span className="text-[8px] font-medium text-slate-400 mt-2 px-1">{new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSend} className="p-8 bg-white border-t border-slate-100">
             <div className="max-w-4xl mx-auto relative">
                <input 
                  type="text" value={inputText} onChange={e => setInputText(e.target.value)} disabled={!!dbError} placeholder="Type a message..."
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl pl-6 pr-16 py-5 text-sm font-bold text-slate-900 outline-none focus:border-indigo-600 focus:bg-white transition-all shadow-sm"
                />
                <button type="submit" disabled={!inputText.trim() || !!dbError} className="absolute right-2 top-1/2 -translate-y-1/2 p-3 bg-indigo-600 text-white rounded-xl shadow-lg hover:bg-indigo-700 transition-all disabled:opacity-30"><Send size={20} /></button>
             </div>
          </form>
        </div>
      </div>

      {/* Member Management Modal */}
      {showMemberModal && currentGroup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm animate-fade-in" onClick={() => setShowMemberModal(false)}>
           <div className="w-full max-w-md bg-white rounded-[2.5rem] shadow-2xl border border-white overflow-hidden animate-bounce-in" onClick={e => e.stopPropagation()}>
              <div className="p-8 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                 <div>
                   <h3 className="text-xl font-black text-slate-900 uppercase tracking-tight">Channel Members</h3>
                   <p className="text-[9px] font-black text-indigo-600 uppercase tracking-widest mt-1">{currentGroup.name}</p>
                 </div>
                 <button onClick={() => setShowMemberModal(false)} className="p-2 hover:bg-white rounded-xl transition-all text-slate-400"><X size={24}/></button>
              </div>
              <div className="p-4 max-h-[400px] overflow-y-auto custom-scrollbar">
                 <div className="space-y-2 mb-6">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2">Currently In Conversation</span>
                    {currentGroup.members?.map(email => (
                       <div key={email} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl">
                          <div className="flex items-center gap-3">
                             <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-slate-400 shadow-sm border border-slate-100"><User size={18}/></div>
                             <p className="text-xs font-bold text-slate-900">{email}</p>
                          </div>
                          {currentUser.role === 'ADMIN' && email !== currentUser.email && (
                            <button onClick={() => handleRemoveMember(email)} className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all" title="Remove Member"><UserMinus size={18}/></button>
                          )}
                       </div>
                    ))}
                 </div>
                 {currentUser.role === 'ADMIN' && (
                   <div className="space-y-2 border-t border-slate-100 pt-6">
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-2">Invite Colleagues</span>
                      {allUsers.filter(u => !currentGroup.members?.includes(u.email)).map(u => (
                        <button key={u.id} onClick={() => handleAddMember(u.email)} className="w-full flex items-center justify-between p-4 hover:bg-slate-50 rounded-2xl transition-all text-left">
                           <p className="text-xs font-bold text-slate-700">{u.email}</p>
                           <UserPlus size={18} className="text-indigo-600"/>
                        </button>
                      ))}
                   </div>
                 )}
              </div>
           </div>
        </div>
      )}

      {/* Create Group Modal */}
      {showCreateGroup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm animate-fade-in" onClick={() => setShowCreateGroup(false)}>
           <div className="w-full max-w-md bg-white rounded-[2.5rem] shadow-2xl border border-white overflow-hidden animate-bounce-in" onClick={e => e.stopPropagation()}>
              <div className="p-8">
                <h3 className="text-xl font-black text-slate-900 uppercase tracking-tight mb-6 text-center">Establish New Group</h3>
                <input 
                  type="text" value={newGroupName} onChange={e => setNewGroupName(e.target.value)} placeholder="Group Name (e.g. Fraud Investigation)"
                  className="w-full p-5 bg-slate-50 border-2 border-slate-100 rounded-2xl font-bold text-sm outline-none focus:border-indigo-600 transition-all mb-4"
                />
                <div className="flex gap-3">
                   <button onClick={() => setShowCreateGroup(false)} className="flex-1 py-4 text-xs font-black uppercase text-slate-400 hover:bg-slate-50 rounded-xl transition-all">Cancel</button>
                   <button onClick={handleCreateGroup} className="flex-[2] py-4 bg-indigo-600 text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-lg hover:bg-indigo-700 transition-all">Form Group</button>
                </div>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};
