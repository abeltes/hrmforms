//
// frmwebsocketjsi.js
//
// Copyright (c) 2017, Oracle and/or its affiliates. All rights reserved.
//
//    NAME
//     frmwebsocketjsi.js - Forms WebSocket JavaScript Integrator
//
//    DESCRIPTION
//     The Forms WebSocketJSI library exposes APIs which can be used to manage
//     WebSocket session with Forms client. The communication channel created
//     with Forms client can be used to raise events from JavaScript client
//     to Forms client. The APIs - connectToServer(), beginSession() and 
//     raiseEvents() are used to connect to a WebSocket server, create a 
//     WebSocket session with Forms client and to raise events to Forms client
//     respectively.
//
//    NOTES
//     This file is required by the Oracle Forms add-on WebSocketJSI. Changes to
//     this file are not permitted. Please contact Oracle Support Services for 
//     any issues encountered while using this file.
//

(function(window)
{
    'use strict';

    function define_library()
    {
        var frmwebsocketjsi = {};
        var websocket = null;
        var idleSessionTimer = null;
        var onCloseCallback = null;
        
        // Idle session timeout in minutes (default value is 5 minutes)
        var sessionTimeout = 5; 

        // Used for sharing given Forms Session Id with the server
        var FORMS_SESSON_ID = "formssessionid";
        
        // Session timeout request
        var SESSION_TIMEOUT = "setsessiontimeout";
        
        // I AM ALIVE request
        var I_AM_ALIVE = "iamalive";

        // Error/Alert message
        var ERROR_ALERT = "erroralert";

        // Javascript evaluation requests
        var EVAL_JS_EXPR = "evaljsexpr";
        var EVAL_JS_FUNCTION = "evaljsfunction";
                
        // WebSocket protocol
        var WEBSOCKET_PROTOCOL = "ws://";
        var WEBSOCKET_SUBPROTOCOL = "websocketjsijavascript";

        // WebSocket resource
        var WEBSOCKET_RESOURCE = "/formswebsocketjsi";

        // IP address used for connecting to WebSocket Server
        var serverIPAddress = "[::1]";

        // Log message to console
        function log(data) 
        {
            console.log(data);
        } 
        
        // Timer function to manage idle session timeout. If session timeout value
        // is more than the default value of 5 minutes then IAMALIVE data packets 
        // will be sent to server at an interval of 4.5 minutes during the
        // the session timeout duration.
        function idleTimeOutSessionTimer() 
        {
            var mainObj = this;
            
            // Session timeOut value
            var timeOut;
            
            // Time interval at which IAMALIVE packets will be sent to server
            var timeInterval; 
            
            // To track the remainder time if timeOut is not a multiple of 
            // timeInterval
            var remainingTime;
            
            // Number of IAMALIVE packets to be sent to server during timeOut
            var pktCount;
            
            // Object to timer
            var aliveTimer = null;
            
            // Function to stop the aliveTimer
            this.stop = function() 
            {
                if ( aliveTimer ) 
                {
                    clearInterval(aliveTimer);
                    aliveTimer = null;
                }
                return this;
            }
            
            // Function to start aliveTimer
            this.start = function() 
            {
                if ( !aliveTimer ) 
                {
                    // Set IAMALIVE timer. IAMALIVE data packets will be sent periodically
                    // to WebSocket server. The 'timeInterval' defines the interval after
                    // which IAMALIVE packet will be sent.
                    aliveTimer = setInterval(function() {sendIAmAlive();}, timeInterval);
                }
                return this;
            }
            
            // Function to reset aliveTimer.
            this.reset = function(newTimeout) 
            {
                // Check if time out value is a positive integer
                if ( newTimeout <= 0 )
                {
                   // Negative value indicates that IAMALIVE packets will
                   // be sent forever. Session will be stopped when user 
                   // disconnects the session manually.
                   pktCount = -1;
                   return this;
                }
                
                // Set timeOut with new value
                timeOut = newTimeout;
                
                // Time interval at which IAMALIVE packets will be sent to server. 
                // The packet will be sent after every four and half minutes.
                // The value assigned to timeInterval is in milliseconds.
                timeInterval = 270000;
                
                // Divide total timeOut duration with the timeInterval to get 
                // the packet count. The floor value will be considered here.
                pktCount = ~~(timeOut/timeInterval);
                
                // Get the remainder
                remainingTime = timeOut%timeInterval;
                
                // If new timeOut is less than timeInterval, update timeInterval
                if ( pktCount == 0 ) 
                {
                    timeInterval = timeOut;
                }
                
                return this.stop().start();
            }
            
            // Function to send IAMALIVE data packcets to server
            function sendIAmAlive() 
            {               
                // Stop alive timer if all IAMALIVE packets are sent OR 
                // if frmwebsocketjsi object returns error while raising
                // the IAMALIVE request
                if ( pktCount == 0 || frmwebsocketjsi.raiseEvent(I_AM_ALIVE, "") !== 1 )
                {
                    // Stop alive timer
                    mainObj.stop();
                    
                    // Close current session. Either session has reached the
                    // idle session timeOut limit or an error has occurred in
                    // the websocket.
                    frmwebsocketjsi.closeSession();
                    return;
                }
                
                if ( pktCount >= 0 )
                {
                    // Update pktCount
                    pktCount--;
                
                    // If all IAMALIVE packets are sent and we still have
                    // some remainder time then reset the timer such that
                    // it should wait for the remainder of the time.
                    if ( pktCount == 0 && remainingTime !== 0 ) 
                    {
                        mainObj.reset(remainingTime);
                    }
                }
                
                // If in case pktCount is negative then IAMALIVE
                // data packets will be sent forever / till user disconnects 
                // the session manually.
            }
            
            // Create timer. The timer will be created using the default session
            // timeout value.
            this.reset(sessionTimeout*60*1000);
        }

        // Public method to fetch WebSocket state
        frmwebsocketjsi.getConnectionStatus = function() 
        {
            return websocket.readyState;
        }

        // Public method to fetch WebSocket bufferedAmount
        frmwebsocketjsi.getBufferedAmount = function()
        {
            if ( websocket == null ) return -1;
            return websocket.bufferedAmount;
        }

        // Initiate request for connecting with the given Forms session id
        frmwebsocketjsi.beginSession = function(formsSessionId) 
        {
            // Send request to server.
            return this.raiseEvent(FORMS_SESSON_ID, formsSessionId);
        }

        // Request for connecting to WebSocket server 
        frmwebsocketjsi.connectToServer = function(serverPort) 
        {
            // Construct URI 
            var serverUrl = WEBSOCKET_PROTOCOL + 
                            serverIPAddress+":"+serverPort + 
                            WEBSOCKET_RESOURCE;

            log("Connecting to " + serverIPAddress+":"+serverPort);

            // Open WebSocket
            websocket = new WebSocket(serverUrl, WEBSOCKET_SUBPROTOCOL);

            // This method will be called when WebSocket connection is established.
            websocket.onopen = function () 
            {
                // Create idle Session Timer
                idleSessionTimer = new idleTimeOutSessionTimer();

                console.log("Connected to the server");
            };

            // This method will be called when it receives data from server
            websocket.onmessage = function (evt) 
            {
                // Decode data received from server.
                var message = parseData(evt.data);

                // Check eventname and perform specific operation.
                // Server has sent back the FORMS_SESSON_ID indication this client
                // is connected with the given Forms session id.
                if ( message.eventname.startsWith(FORMS_SESSON_ID) ) 
                {
                    log("Connected with given session id.");
                }
                // Received session timeout value from server/peer. Use this
                // as idle session timeout value.
                else if ( message.eventname.startsWith(SESSION_TIMEOUT) ) 
                {
                    sessionTimeout = parseInt(message.eventpayload);
                }
                // Error/Alert is received from server
                else if ( message.eventname.startsWith(ERROR_ALERT) ) 
                {
                    log(message.eventpayload);
                }
                // Request to evaluate JS expression. It just evaluates 
                // the JS expression and does not return the result back.
                else if ( message.eventname.startsWith(EVAL_JS_EXPR) )
                {
                    evaluateJavaScript(message.eventpayload);
                }
                // Request to evaluate JS function/expression. It evaluates 
                // the JS expression and returns back the result
                else if ( message.eventname.startsWith(EVAL_JS_FUNCTION) )
                {
                    var evaluatedStr = evaluateJavaScript(message.eventpayload);

                    // Send evaluated string back to Forms session
                    frmwebsocketjsi.raiseEvent(message.eventname, evaluatedStr);
                }
                // Ignore anyother requests
                
                // Some activity has happened, reset the timer.
                idleSessionTimer.reset(sessionTimeout*60*1000);
            };

            // This method will be called when WebSocket connection is closed.
            websocket.onclose = function () 
            {
                log("Connection is closed.");
                    
                // Stop the timer if it was started
                if ( idleSessionTimer ) {
                    idleSessionTimer.stop();
                }
                websocket = null;

                // Notify external listener
                if ( onCloseCallback ) {
                    onCloseCallback();
                }
            };

            // This method will be called when there is any error in communication.
            websocket.onerror = function (err) 
            {
                // Do nothing
            };
        }

        // Decode the encoded data received from the server.
        // The encoded data will be in this format:
        // EventNameLen:EventNameEventPayloadLen:EventPayload
        function parseData(jsiMessage) 
        {
            // Index the current position
            var current_idx = 0;

            // Read length field from data
            var eventNameLenStr = getDataLenStr(jsiMessage);

            // Convert lenght string to integer
            var eventNameLen = parseInt(eventNameLenStr);

            // Increment the current position
            current_idx = eventNameLenStr.length + ":".length;

            // Chop off what is alread processed
            jsiMessage = jsiMessage.substring(current_idx);

            // Read EventName field from data
            var eventName = getData(eventNameLen, jsiMessage);

            // Chop off the EventName from data
            jsiMessage = jsiMessage.substring(eventNameLen);

            // Repeat above steps to read PayLoad from data
            // Read lenght field from data
            var eventPayLoadLenStr = getDataLenStr(jsiMessage);

            // Convert lenght to integer
            var eventPayLoadLen = parseInt(eventPayLoadLenStr);

            // Increment current position
            current_idx = eventPayLoadLenStr.length + ":".length;

            // Chop off lenth field
            jsiMessage = jsiMessage.substring(current_idx);
  
            // Read EventPayLoad from data
            var eventPayLoad = getData(eventPayLoadLen, jsiMessage);

            //Construct JS Object and return
            return {eventname: eventName, eventpayload: eventPayLoad};
        }

        // Read Length field from given data. The format is : 
        // EventNameLen:EventName
        function getDataLenStr(data) 
        {
            var idx = data.indexOf(":");
            return data.substring(0, idx);
        }
  
        // Read string of length 'length' from data
        function getData(length, data) 
        {
            return data.substring(0, length);
        }

        // Encode data before sending to server
        function encodeData(data)
        {
            return (""+data).length+":"+data;
        }
                
        // Evaluate given JavaScript code
        function evaluateJavaScript(jsCode) 
        {
            var result;
            try
            {
                result = String(eval(jsCode));
            }
            catch ( e )
            {
                result = "";
                frmwebsocketjsi.raiseEvent(ERROR_ALERT, "" + e);
            }
            return result;
        }

        // Send message to WebSocket server
        frmwebsocketjsi.raiseEvent = function(eventName, eventPayload) 
        {
            // Check websocket object
            if ( websocket == null )
            {
                return -1;
            }
            
            // Send if WebSocket status is ready
            if ( websocket.readyState == 1 ) 
            {
                // Encode given data before sending
                var msg = encodeData(eventName)+encodeData(eventPayload);
                websocket.send(msg);
                
                // Reset timer, user is raising a request.
                if ( !eventName.startsWith(I_AM_ALIVE) ) 
                {
                    idleSessionTimer.reset(sessionTimeout*60*1000);
                }
            }

            // Return WebSocket status
            return websocket.readyState;
        }

        // Close WebSocket session
        frmwebsocketjsi.closeSession = function() 
        {
            if ( websocket !== null ) 
            {
                websocket.close();
            }
        }

        // Register a callback for when the connection closes
        frmwebsocketjsi.onClose = function(callback)
        {
            onCloseCallback = callback;
        }

        // Prototype for startsWith
        String.prototype.startsWith = function (str) 
        {
            return this.indexOf(str) == 0;
        };

        return frmwebsocketjsi;
    }
 
    //define globally if it doesn't already exist
    if ( typeof(frmwebsocketjsi) === 'undefined' )
    {
        window.frmwebsocketjsi = define_library();
    }
    else
    {
        console.log("frmwebsocketjsi already defined.");
    }

}
)(window);
