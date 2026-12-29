import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

import 'repository.dart';

typedef Json = Map<String, dynamic>;

/// Where the refresh token stays between runs.
abstract interface class TokenStore {
  Future<String?> read();

  /// Null forgets it.
  Future<void> write(String? token);
}

class SecureTokenStore implements TokenStore {
  static const _storage = FlutterSecureStorage();
  static const _key = 'refresh_token';

  @override
  Future<String?> read() => _storage.read(key: _key);

  @override
  Future<void> write(String? token) => _storage.write(key: _key, value: token);
}

/// Sends requests, and keeps the session alive.
///
/// The access token lasts minutes. When it ends, one call trades the refresh
/// token for new ones while the others wait for it.
class ApiClient {
  ApiClient({required this.baseUrl, required this.store, http.Client? client})
    : _client = client ?? http.Client();

  /// Ends with a slash, for example `https://api.example.com/v1/`.
  final Uri baseUrl;
  final TokenStore store;
  final http.Client _client;

  static const _timeout = Duration(seconds: 30);

  void Function() onSignedOut = () {};
  String? _accessToken;
  Future<void>? _refreshing;

  Future<void> startSession(Json tokens) async {
    _accessToken = tokens['accessToken'] as String;
    await store.write(tokens['refreshToken'] as String);
  }

  Future<void> endSession() async {
    _accessToken = null;
    await store.write(null);
  }

  Future<dynamic> get(String path, [Map<String, String>? query]) =>
      _json('GET', path, query: query);

  Future<dynamic> post(String path, [Object body = const <String, Object>{}]) =>
      _json('POST', path, body: body);

  Future<dynamic> patch(String path, Object body) =>
      _json('PATCH', path, body: body);

  Future<dynamic> put(String path, Object body) =>
      _json('PUT', path, body: body);

  Future<void> delete(String path) => _json('DELETE', path);

  Future<Uint8List> bytes(String path) async =>
      (await _send(() => http.Request('GET', baseUrl.resolve(path)))).bodyBytes;

  Future<dynamic> upload(String path, Uint8List photo) async {
    final response = await _send(
      () => http.MultipartRequest('POST', baseUrl.resolve(path))
        ..files.add(
          http.MultipartFile.fromBytes('file', photo, filename: 'photo'),
        ),
    );
    return _decode(response);
  }

  Future<dynamic> _json(
    String method,
    String path, {
    Map<String, String>? query,
    Object? body,
  }) async => _decode(
    await _send(() {
      final uri = baseUrl.resolve(path).replace(queryParameters: query);
      final request = http.Request(method, uri);
      if (body != null) {
        request
          ..headers['content-type'] = 'application/json'
          ..body = jsonEncode(body);
      }
      return request;
    }),
  );

  /// [build] runs again for the second try, since a request is sent only once.
  Future<http.Response> _send(http.BaseRequest Function() build) async {
    if (_accessToken == null && await store.read() != null) await _refresh();
    final token = _accessToken;
    final response = await _once(build(), token);
    if (response.statusCode != 401 || token == null) return _checked(response);
    // Another call may have replaced the token meanwhile.
    if (_accessToken == token) await _refresh();
    return _checked(await _once(build(), _accessToken));
  }

  Future<http.Response> _once(http.BaseRequest request, String? token) async {
    if (token != null) request.headers['authorization'] = 'Bearer $token';
    try {
      return await http.Response.fromStream(
        await _client.send(request).timeout(_timeout),
      );
    } on Exception catch (error) {
      debugPrint('${request.method} ${request.url.path} failed: $error');
      throw const ApiException('offline');
    }
  }

  Future<void> _refresh() =>
      _refreshing ??= _trade().whenComplete(() => _refreshing = null);

  Future<void> _trade() async {
    final refreshToken = await store.read();
    if (refreshToken == null) throw const ApiException(ApiException.signedOut);
    final request = http.Request('POST', baseUrl.resolve('auth/refresh'))
      ..headers['content-type'] = 'application/json'
      ..body = jsonEncode({'refreshToken': refreshToken});
    final response = await _once(request, null);
    if (response.statusCode == 401) {
      await endSession();
      onSignedOut();
      throw const ApiException(ApiException.signedOut);
    }
    await startSession(_decode(_checked(response)) as Json);
  }

  static http.Response _checked(http.Response response) {
    if (response.statusCode < 400) return response;
    var code = 'http_${response.statusCode}';
    try {
      final body = jsonDecode(response.body);
      if (body case {'code': final String known}) code = known;
    } on FormatException {
      // Not from our server, for example a proxy's error page.
    }
    throw ApiException(code);
  }

  static dynamic _decode(http.Response response) => response.bodyBytes.isEmpty
      ? null
      : jsonDecode(utf8.decode(response.bodyBytes));
}
