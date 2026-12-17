// CHEMIN: src/main/java/app/SessionSure.java
// ATTENDU: rien
@WebServlet("/SessionSure")
public class SessionSure extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = request.getParameter("langue");
    String langue = "fr".equals(param) ? "fr" : "en";
    request.getSession().setAttribute("langue", "en");
  }
}
