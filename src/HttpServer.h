/* HttpServer.h

   Copyright (C) 2014 - 2026 Marc Postema (mpostema09 -at- gmail.com)

   This program is free software; you can redistribute it and/or
   modify it under the terms of the GNU General Public License
   as published by the Free Software Foundation; either version 2
   of the License, or (at your option) any later version.

   This program is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU General Public License for more details.

   You should have received a copy of the GNU General Public License
   along with this program; if not, write to the Free Software
   Foundation, Inc., 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA.
   Or, point your browser to http://www.gnu.org/copyleft/gpl.html
*/
#ifndef HTTP_SERVER_H_INCLUDE
#define HTTP_SERVER_H_INCLUDE HTTP_SERVER_H_INCLUDE

#include <FwDecl.h>
#include <base/LogThrottle.h>
#include <base/ThreadBase.h>
#include <HttpcServer.h>

#include <chrono>
#include <string>
#include <vector>

FW_DECL_NS0(Properties);
FW_DECL_NS0(StreamManager);
FW_DECL_NS1(base, XMLSupport);

/// HTTP Server
class HttpServer :
	public base::ThreadBase,
	public HttpcServer {
		// =======================================================================
		// Constructors and destructor
		// =======================================================================
	public:

		HttpServer(
			base::XMLSupport& xml,
			StreamManager& streamManager,
			const Properties& properties);

		virtual ~HttpServer();

		// =======================================================================
		// -- Other member functions ---------------------------------------------
		// =======================================================================
	public:

		/// Call this to initialize, setup and start this server
		virtual void initialize(
			int port,
			bool nonblock);

	protected:

		/// Thread function
		virtual void threadEntry() final;

		/// Method for getting the required files
		virtual bool methodGet(SocketClient &client, bool headOnly) final;

		/// Method for getting the required files
		virtual bool methodPost(SocketClient &client) final;

		///
		std::size_t readFile(const char *filePath, std::string &data) const;

	private:

		struct EventClient {
			SocketClient *client;
			unsigned int generation;
			unsigned long long logCount;
			std::string pending;
			bool xml;
			bool log;
		};

		/// Add a client for /events, 'xml' and 'log' are the events it wants
		void addEventClient(SocketClient &client, bool xml, bool log);

		///
		void sendEvents();

		///
		void removeClosedEventClients();

		/// Send what is waiting for this client, false when the client is closed
		bool flushEventClient(EventClient &eventClient);

		// =======================================================================
		// Data members
		// =======================================================================
	private:

		base::XMLSupport &_xml;
		std::vector<EventClient> _eventClients;
		std::string _eventXml;
		std::chrono::steady_clock::time_point _eventXmlTime;
		std::chrono::steady_clock::time_point _eventPingTime;

		/// A client (a router, for example) can ask for the same file every minute
		base::LogThrottle _requestedLog;
};

#endif // HTTP_SERVER_H_INCLUDE
