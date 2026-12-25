import 'dart:convert';
import 'package:flutter_web_auth_2/flutter_web_auth_2.dart';
import 'package:http/http.dart' as http;
import 'storage_service.dart';

class ApiService {
  Future<String> _baseUrl() async {
    final url = await StorageService().getServerUrl();
    return url ?? '';
  }

  Future<String> login(String email, String password) async {
    final base = await _baseUrl();
    final response = await http.post(
      Uri.parse('$base/auth/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email, 'password': password}),
    );
    if (response.statusCode == 200 || response.statusCode == 201) {
      final data = jsonDecode(response.body);
      return data['accessToken'] as String;
    }
    throw Exception('Login failed: ${response.statusCode}');
  }

  Future<List<dynamic>> getWorkflows() async {
    final base = await _baseUrl();
    final token = await StorageService().getToken();
    final response = await http.get(
      Uri.parse('$base/workflows'),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $token',
      },
    );
    if (response.statusCode == 200) {
      return jsonDecode(response.body) as List<dynamic>;
    }
    throw Exception('Failed to load workflows: ${response.statusCode}');
  }

  Future<void> toggleWorkflow(String id, bool enabled) async {
    final base = await _baseUrl();
    final token = await StorageService().getToken();
    final response = await http.patch(
      Uri.parse('$base/workflows/$id'),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $token',
      },
      body: jsonEncode({'enabled': enabled}),
    );
    if (response.statusCode != 200) {
      throw Exception('Failed to toggle workflow: ${response.statusCode}');
    }
  }

  /// Opens Google's sign-in page in the system browser; the server ends the
  /// flow by redirecting to this app's deep link with the token or an error.
  Future<String> loginWithGoogle() async {
    final base = await _baseUrl();
    final callback = await FlutterWebAuth2.authenticate(
      url: '$base/auth/google?client=mobile',
      callbackUrlScheme: googleCallbackScheme,
    );
    return tokenFromCallback(callback);
  }
}

/// Must match MOBILE_CALLBACK in server/src/auth/auth.controller.ts
/// and the CallbackActivity scheme in AndroidManifest.xml
const googleCallbackScheme = 'eu.epitech.area';

/// Thrown with the server's error code: `email_taken` or `google_failed`
class GoogleLoginError implements Exception {
  final String code;
  GoogleLoginError(this.code);
}

/// Reads `eu.epitech.area://auth/callback#token=...` (or `#error=...`)
String tokenFromCallback(String callbackUrl) {
  final params = Uri.splitQueryString(Uri.parse(callbackUrl).fragment);
  final token = params['token'];
  if (token != null && token.isNotEmpty) return token;
  throw GoogleLoginError(params['error'] ?? 'google_failed');
}
